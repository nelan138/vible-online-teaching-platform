import { updateCourseSchema } from "#shared/schemas";
import { updateCourse } from "../../../services/courses";

export default defineEventHandler(async (event) => {
  const user = requireRole(event, "teacher");
  const courseId = uuidParam(event, "courseId");
  const input = await parseBody(event, updateCourseSchema);
  return updateCourse(useDb(event), user, courseId, input);
});
