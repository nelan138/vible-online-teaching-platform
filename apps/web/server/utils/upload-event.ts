import type { H3Event } from "h3";
import { UploadError, uploadToR2, type R2Like, type UploadResult } from "./upload";

/** The R2 bucket binding (`R2_BUCKET`) on the Cloudflare runtime. */
export function getR2Bucket(event: H3Event): R2Like {
  const env = (event.context as { cloudflare?: { env?: { R2_BUCKET?: R2Like } } }).cloudflare
    ?.env;
  if (!env?.R2_BUCKET) {
    throw createError({ statusCode: 500, statusMessage: "Storage is not configured." });
  }
  return env.R2_BUCKET;
}

/**
 * Raw-body upload for a Nitro route: reads Content-Type, Content-Length and
 * X-File-Name, streams the body into R2 and maps `UploadError` to an HTTP error.
 */
export async function streamUpload(event: H3Event, key: string): Promise<UploadResult> {
  const r2 = getR2Bucket(event);
  try {
    return await uploadToR2(r2, {
      key,
      body: getRequestWebStream(event) ?? null,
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
