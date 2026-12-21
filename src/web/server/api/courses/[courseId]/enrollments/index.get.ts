import { listCourseEnrollments } from "../../../../services/enrollments";

export default defineEventHandler((event) => {
  const user = requireRole(event, "teacher");
  return listCourseEnrollments(useDb(event), user, uuidParam(event, "courseId"));
});
