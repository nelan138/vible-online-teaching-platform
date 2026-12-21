import { listStudentEnrollments } from "../../services/enrollments";

export default defineEventHandler((event) => {
  const user = requireRole(event, "student");
  return listStudentEnrollments(useDb(event), user);
});
