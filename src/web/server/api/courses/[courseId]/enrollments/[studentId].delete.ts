import { removeEnrollment } from "../../../../services/enrollments";

export default defineEventHandler(async (event) => {
  const user = requireRole(event, "teacher");
  await removeEnrollment(useDb(event), user, uuidParam(event, "courseId"), uuidParam(event, "studentId"));
  return sendNoContent(event);
});
