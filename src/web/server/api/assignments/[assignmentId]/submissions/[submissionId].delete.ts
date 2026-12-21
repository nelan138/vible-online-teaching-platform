import { withdrawSubmission } from "../../../../services/submissions";

export default defineEventHandler(async (event) => {
  const user = requireRole(event, "student");
  const { storageKey } = await withdrawSubmission(
    useDb(event),
    user,
    uuidParam(event, "assignmentId"),
    uuidParam(event, "submissionId"),
  );
  // The rows are gone; removing the object is best effort (the reconciler backs it up).
  deleteOnFailure((p) => event.waitUntil(p), getR2Bucket(event), storageKey);
  return sendNoContent(event);
});
