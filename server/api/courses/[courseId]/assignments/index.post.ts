import { createAssignmentSchema } from "#shared/schemas";
import { createAssignment } from "../../../../services/content";

export default defineEventHandler(async (event) => {
  const user = requireRole(event, "teacher");
  const courseId = uuidParam(event, "courseId");
  const input = await parseBody(event, createAssignmentSchema);
  const assignment = await createAssignment(useDb(event), user, courseId, input);
  setResponseStatus(event, 201);
  return assignment;
});
