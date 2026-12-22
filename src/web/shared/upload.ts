/** BR-06 / NFR-08: shared upload rules, used by the upload route and its tests. */

/** 20 MiB. A file of exactly this size is accepted. */
export const MAX_UPLOAD_BYTES = 20_971_520;

export interface UploadFileType {
  /** Lower-case extension including the dot. */
  readonly extension: string;
  /** Accepted declared MIME types (lower-case, no parameters). */
  readonly mimeTypes: readonly string[];
  /** Plain text has no magic bytes and is validated as UTF-8 instead. */
  readonly signature: readonly number[] | null;
}

const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d] as const; // %PDF-
const ZIP = [0x50, 0x4b, 0x03, 0x04] as const; // PK\x03\x04 (ZIP and Office Open XML)
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const JPEG = [0xff, 0xd8, 0xff] as const;

const OOXML = "application/vnd.openxmlformats-officedocument";

export const ALLOWED_UPLOAD_TYPES: readonly UploadFileType[] = [
  { extension: ".txt", mimeTypes: ["text/plain"], signature: null },
  { extension: ".pdf", mimeTypes: ["application/pdf"], signature: PDF },
  { extension: ".docx", mimeTypes: [`${OOXML}.wordprocessingml.document`], signature: ZIP },
  { extension: ".pptx", mimeTypes: [`${OOXML}.presentationml.presentation`], signature: ZIP },
  { extension: ".xlsx", mimeTypes: [`${OOXML}.spreadsheetml.sheet`], signature: ZIP },
  {
    extension: ".zip",
    mimeTypes: ["application/zip", "application/x-zip-compressed"],
    signature: ZIP,
  },
  { extension: ".png", mimeTypes: ["image/png"], signature: PNG },
  { extension: ".jpg", mimeTypes: ["image/jpeg"], signature: JPEG },
  { extension: ".jpeg", mimeTypes: ["image/jpeg"], signature: JPEG },
];

/** Longest signature, i.e. how many head bytes must be read before sniffing. */
export const MAX_SIGNATURE_LENGTH = Math.max(
  ...ALLOWED_UPLOAD_TYPES.map((t) => t.signature?.length ?? 0),
);

export const MAX_FILE_NAME_LENGTH = 255;

export function findUploadType(extension: string): UploadFileType | undefined {
  const ext = extension.toLowerCase();
  return ALLOWED_UPLOAD_TYPES.find((t) => t.extension === ext);
}

/** Extension with the leading dot, lower-cased; "" when there is none. */
export function fileExtension(fileName: string): string {
  const i = fileName.lastIndexOf(".");
  return i <= 0 ? "" : fileName.slice(i).toLowerCase();
}

export function matchesSignature(head: Uint8Array, signature: readonly number[]): boolean {
  if (head.length < signature.length) return false;
  return signature.every((byte, i) => head[i] === byte);
}

/**
 * Removes path separators and control characters and truncates to 255
 * characters. The result is metadata only and is never used in an object key.
 */
export function sanitizeFileName(name: string): string {
  // eslint-disable-next-line no-control-regex
  const cleaned = name.replace(/[\u0000-\u001f\u007f/\\]/g, "").trim();
  return cleaned.slice(0, MAX_FILE_NAME_LENGTH);
}
