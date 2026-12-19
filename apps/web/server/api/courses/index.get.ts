import { listTeacherCourses } from "../../services/courses";

export default defineEventHandler((event) => {
  const user = requireRole(event, "teacher");
  return listTeacherCourses(useDb(event), user);
});
