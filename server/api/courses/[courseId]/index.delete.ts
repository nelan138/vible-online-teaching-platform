import { deleteCourse } from "../../../services/courses";

export default defineEventHandler(async (event) => {
  const user = requireRole(event, "teacher");
  await deleteCourse(useDb(event), user, uuidParam(event, "courseId"));
  return sendNoContent(event);
});
