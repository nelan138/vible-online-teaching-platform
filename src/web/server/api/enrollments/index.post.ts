import { requestEnrollmentSchema } from "#shared/schemas";
import { requestEnrollment } from "../../services/enrollments";

export default defineEventHandler(async (event) => {
  const user = requireRole(event, "student");
  const { inviteCode } = await parseBody(event, requestEnrollmentSchema);
  const enrollment = await requestEnrollment(useDb(event), user, inviteCode);
  setResponseStatus(event, 201);
  return enrollment;
});
