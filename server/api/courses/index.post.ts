import { createCourseSchema } from "#shared/schemas";
import { createCourse } from "../../services/courses";

export default defineEventHandler(async (event) => {
  const user = requireRole(event, "teacher");
  const input = await parseBody(event, createCourseSchema);
  const course = await createCourse(useDb(event), user, input);
  setResponseStatus(event, 201);
  return course;
});
