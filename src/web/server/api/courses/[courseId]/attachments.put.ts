import { courseFileKey, insertAttachment } from "../../../services/attachments";
import { getCourseAccess, requireOwner } from "../../../services/access";

// Raw-body upload (ADR-004 section 1). The file is stored unattached; the
// client then passes the returned id as `attachmentIds` when it creates or
// edits a material or assignment. Unattached files are reconciled nightly.
export default defineEventHandler(async (event) => {
  const user = requireRole(event, "teacher");
  const courseId = uuidParam(event, "courseId");
  const db = useDb(event);
  // Authorize before reading a single body byte.
  requireOwner(await getCourseAccess(db, user, courseId, { checkVersion: true }));

  const id = crypto.randomUUID();
  const key = courseFileKey(courseId, id);
  const stored = await streamUpload(event, key);
  try {
    const file = await insertAttachment(db, {
      id,
      uploaderId: user.id,
      storageKey: key,
      fileName: stored.fileName,
      mimeType: stored.mimeType,
      sizeBytes: stored.sizeBytes,
    });
    setResponseStatus(event, 201);
    return file;
  } catch (error) {
    if (uploadWriteRejected(error)) deleteOnFailure((p) => event.waitUntil(p), getR2Bucket(event), key);
    throw apiError(500, "UPLOAD_FAILED", "The file could not be saved. Please retry.");
  }
});
