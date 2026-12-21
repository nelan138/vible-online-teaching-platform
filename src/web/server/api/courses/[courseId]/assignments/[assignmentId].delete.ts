import { deleteAssignment } from "../../../../services/content";

export default defineEventHandler(async (event) => {
  const user = requireRole(event, "teacher");
  await deleteAssignment(
    useDb(event),
    user,
    uuidParam(event, "courseId"),
    uuidParam(event, "assignmentId"),
  );
  return sendNoContent(event);
});
