import { detachAssignmentFile } from "../../../../../../services/content";

export default defineEventHandler(async (event) => {
  const user = requireRole(event, "teacher");
  await detachAssignmentFile(
    useDb(event),
    user,
    uuidParam(event, "courseId"),
    uuidParam(event, "assignmentId"),
    uuidParam(event, "attachmentId"),
  );
  return sendNoContent(event);
});
