import type { H3Event } from "h3";
import { createStorageClient, neonBucket } from "../storage/neon";
import { UploadError, uploadToR2, type R2Like, type UploadResult } from "./upload";

/** `R2Like` plus the read side, which downloads use. */
export interface R2Bucket extends R2Like {
  get(key: string): Promise<{ body: ReadableStream<Uint8Array> } | null>;
}

let storage: R2Bucket | undefined;

/** Keep the local Wrangler binding. On Render use the private Neon bucket. */
export function getR2Bucket(event: H3Event): R2Bucket {
  const env = (event.context as { cloudflare?: { env?: { R2_BUCKET?: R2Bucket } } }).cloudflare
    ?.env;
  if (env?.R2_BUCKET) return env.R2_BUCKET;
  return storage ??= neonBucket(createStorageClient());
}

function uploadBody(event: H3Event) {
  const req = event.node.req;
  if (event.web || typeof req.iterator !== "function") return getRequestWebStream(event) ?? null;

  // H3's Node stream keeps enqueuing bytes after cancellation. Drain rejected
  // uploads without closing the socket before the client receives its 4xx.
  const chunks = req.iterator({ destroyOnReturn: false });
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const chunk = await chunks.next();
      if (chunk.done) controller.close();
      else controller.enqueue(chunk.value);
    },
    async cancel() {
      await chunks.return?.();
      req.resume();
    },
  });
}

/** Validate a raw upload and map upload failures to HTTP errors. */
export async function streamUpload(event: H3Event, key: string): Promise<UploadResult> {
  const r2 = getR2Bucket(event);
  try {
    return await uploadToR2(r2, {
      key,
      body: uploadBody(event),
      headers: {
        contentLength: getRequestHeader(event, "content-length"),
        contentType: getRequestHeader(event, "content-type"),
        fileName: getRequestHeader(event, "x-file-name"),
      },
    });
  } catch (e) {
    if (e instanceof UploadError) {
      throw createError({ statusCode: e.status, statusMessage: e.message });
    }
    throw e;
  }
}
