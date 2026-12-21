import { authorizeDownload, contentDisposition } from "../../services/attachments";

export default defineEventHandler(async (event) => {
  const user = requireUser(event);
  const file = await authorizeDownload(useDb(event), user, uuidParam(event, "attachmentId"));

  const object = await getR2Bucket(event).get(file.storageKey);
  if (!object) throw apiError(404, "FILE_MISSING", "The file is no longer available.");

  return new Response(object.body, {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(file.sizeBytes),
      "Content-Disposition": contentDisposition(file.fileName),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
});
