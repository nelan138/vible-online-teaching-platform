import { reviewEnrollmentSchema } from "#shared/schemas";
import { reviewEnrollment } from "../../../../services/enrollments";

export default defineEventHandler(async (event) => {
  const user = requireRole(event, "teacher");
  const courseId = uuidParam(event, "courseId");
  const studentId = uuidParam(event, "studentId");
  const { status } = await parseBody(event, reviewEnrollmentSchema);
  return reviewEnrollment(useDb(event), user, courseId, studentId, status);
});
