import { isError } from "h3";
import { pgErrorCode } from "./errors";
import {
  MAX_SIGNATURE_LENGTH,
  MAX_UPLOAD_BYTES,
  fileExtension,
  findUploadType,
  matchesSignature,
  sanitizeFileName,
} from "#shared/upload";

/** The part of the R2 binding the uploader needs (keeps this file testable). */
export interface R2Like {
  put(
    key: string,
    value: ReadableStream<Uint8Array> | ArrayBuffer,
    options?: { httpMetadata?: { contentType?: string } },
  ): Promise<unknown>;
  delete(key: string): Promise<void>;
}

export class UploadError extends Error {
  constructor(
    readonly status: 400 | 411 | 413 | 415 | 500,
    message: string,
  ) {
    super(message);
    this.name = "UploadError";
  }
}

export interface UploadHeaders {
  contentLength?: string | null;
  contentType?: string | null;
  /** `X-File-Name`, percent-encoded. */
  fileName?: string | null;
}

export interface ValidatedUpload {
  contentLength: number;
  mimeType: string;
  fileName: string;
  signature: readonly number[] | null;
}

export interface UploadResult {
  key: string;
  sizeBytes: number;
  mimeType: string;
  fileName: string;
}

/** Header checks that run before any body byte is read (ADR-004 section 1). */
export function validateUploadHeaders(h: UploadHeaders): ValidatedUpload {
  const rawLength = h.contentLength?.trim();
  if (!rawLength || !/^\d+$/.test(rawLength)) {
    throw new UploadError(411, "Content-Length is required.");
  }
  const contentLength = Number(rawLength);
  if (!Number.isSafeInteger(contentLength)) {
    throw new UploadError(411, "Content-Length is invalid.");
  }
  if (contentLength === 0) throw new UploadError(400, "The file is empty.");
  if (contentLength > MAX_UPLOAD_BYTES) {
    throw new UploadError(413, "The file is larger than 20 MiB.");
  }

  let decodedName: string;
  try {
    decodedName = decodeURIComponent(h.fileName ?? "");
  } catch {
    throw new UploadError(400, "X-File-Name is not valid percent-encoding.");
  }
  const fileName = sanitizeFileName(decodedName);
  if (!fileName) throw new UploadError(400, "X-File-Name is required.");

  const mimeType = (h.contentType ?? "").split(";")[0]!.trim().toLowerCase();
  const type = findUploadType(fileExtension(fileName));
  if (!type || !type.mimeTypes.includes(mimeType)) {
    throw new UploadError(415, "This file type is not allowed.");
  }
  return { contentLength, mimeType, fileName, signature: type.signature };
}

type FixedLengthCtor = new (n: number) => TransformStream<Uint8Array, Uint8Array>;

/** Workers' `FixedLengthStream`; absent in Node (local emulation and tests). */
function nativeFixedLength(): FixedLengthCtor | undefined {
  return (globalThis as { FixedLengthStream?: FixedLengthCtor }).FixedLengthStream;
}

/** Errors the stream unless exactly `length` bytes pass through. */
function lengthChecker(length: number): TransformStream<Uint8Array, Uint8Array> {
  let seen = 0;
  return new TransformStream({
    transform(chunk, controller) {
      seen += chunk.byteLength;
      if (seen > length) throw new TypeError("Too many bytes written.");
      controller.enqueue(chunk);
    },
    flush() {
      if (seen !== length) throw new TypeError("Too few bytes written.");
    },
  });
}

async function readHead(reader: ReadableStreamDefaultReader<Uint8Array>) {
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < MAX_SIGNATURE_LENGTH) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
  }
  const head = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    head.set(c, offset);
    offset += c.byteLength;
  }
  return head;
}

/** Flush on the last declared byte. R2 can commit the full length before the next pull. */
function checkText(decoder: TextDecoder, chunk: Uint8Array, final: boolean) {
  let text: string;
  try {
    text = decoder.decode(chunk, { stream: !final });
  } catch {
    throw new UploadError(415, "Use UTF-8 encoding for text files.");
  }
  // Allow tabs and line breaks, reject binary control characters.
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x08\x0b\x0e-\x1f\x7f]/.test(text)) {
    throw new UploadError(415, "The file contains binary data.");
  }
}

/**
 * Validates and streams one upload into R2 under `key`. Throws `UploadError`
 * with the status the route should return; nothing is written to R2 unless
 * every check passed.
 */
export async function uploadToR2(
  r2: R2Like,
  input: { key: string; body: ReadableStream<Uint8Array> | null; headers: UploadHeaders },
): Promise<UploadResult> {
  const { key, body, headers } = input;

  let meta: ValidatedUpload;
  try {
    meta = validateUploadHeaders(headers);
  } catch (e) {
    await body?.cancel().catch(() => {});
    throw e;
  }
  if (!body) throw new UploadError(400, "The request has no body.");

  const reader = body.getReader();
  const head = await readHead(reader);
  const decoder = meta.signature ? null : new TextDecoder("utf-8", { fatal: true });
  try {
    if (decoder) checkText(decoder, head, head.byteLength >= meta.contentLength);
    if (meta.signature && !matchesSignature(head, meta.signature)) {
      throw new UploadError(415, "The file content does not match its type.");
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  }

  // Re-assemble: head bytes first, then the rest of the body.
  let received = 0;
  let textError: UploadError | undefined;
  const rest = new ReadableStream<Uint8Array>({
    start(controller) {
      received += head.byteLength;
      controller.enqueue(head);
    },
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) return controller.close();
      if (decoder) {
        try {
          checkText(decoder, value, received + value.byteLength >= meta.contentLength);
        } catch (error) {
          // FixedLengthStream can replace the validation error when it aborts.
          if (error instanceof UploadError) textError = error;
          await reader.cancel().catch(() => {});
          throw error;
        }
      }
      received += value.byteLength;
      controller.enqueue(value);
    },
    cancel: (reason) => reader.cancel(reason),
  });

  try {
    const Native = nativeFixedLength();
    if (Native) {
      // Workers: stream straight into R2 through FixedLengthStream.
      await r2.put(key, rest.pipeThrough(new Native(meta.contentLength)), {
        httpMetadata: { contentType: meta.mimeType },
      });
    } else {
      // Local emulation cannot tell R2 a stream's length, so buffer the
      // (already length-checked, at most 20 MiB) body instead.
      const buffer = await new Response(rest.pipeThrough(lengthChecker(meta.contentLength))).arrayBuffer();
      await r2.put(key, buffer, { httpMetadata: { contentType: meta.mimeType } });
    }
  } catch (error) {
    if (textError) throw textError;
    if (error instanceof UploadError) throw error;
    if (received !== meta.contentLength) {
      throw new UploadError(400, "The body length does not match Content-Length.");
    }
    throw new UploadError(500, "Storing the file failed.");
  }
  return { key, sizeBytes: meta.contentLength, mimeType: meta.mimeType, fileName: meta.fileName };
}

/**
 * Only compensate a definite rejection. A transport error or a failed response
 * conversion can happen after commit, so let reconciliation inspect those keys.
 */
export function uploadWriteRejected(error: unknown): boolean {
  if (isError(error)) return error.statusCode >= 400 && error.statusCode < 500;
  return /^23[0-9A-Z]{3}$/.test(pgErrorCode(error) ?? ""); // Postgres integrity constraint violation
}

/** Best-effort removal after a rejected upload or a committed withdrawal. */
export function deleteOnFailure(
  waitUntil: (promise: Promise<unknown>) => void,
  r2: R2Like,
  key: string,
): void {
  waitUntil(r2.delete(key).catch(() => {}));
}
