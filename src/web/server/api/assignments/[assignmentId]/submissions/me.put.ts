import { submissionFileKey } from "../../../../services/attachments";
import { authorizeSubmit, recordSubmission } from "../../../../services/submissions";

// Raw-body upload (ADR-004 section 1). 201 only after the object is in R2 AND
// the rows are committed (NFR-06); a failed write leaves any earlier
// submission untouched because BR-09 requires removing it first.
export default defineEventHandler(async (event) => {
  const user = requireRole(event, "student");
  const assignmentId = uuidParam(event, "assignmentId");
  const db = useDb(event);
  // Every check that does not need the body runs before any byte is read.
  await authorizeSubmit(db, user, assignmentId);

  const id = crypto.randomUUID();
  const key = submissionFileKey(assignmentId, user.id, id);
  const stored = await streamUpload(event, key);
  try {
    const submission = await recordSubmission(db, user, assignmentId, {
      id,
      storageKey: key,
      fileName: stored.fileName,
      mimeType: stored.mimeType,
      sizeBytes: stored.sizeBytes,
    });
    setResponseStatus(event, 201);
    return submission;
  } catch (e) {
    if (uploadWriteRejected(e)) deleteOnFailure((p) => event.waitUntil(p), getR2Bucket(event), key);
    throw e;
  }
});
