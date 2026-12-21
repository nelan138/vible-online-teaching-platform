import { updateAssignmentSchema } from "#shared/schemas";
import { updateAssignment } from "../../../../services/content";

export default defineEventHandler(async (event) => {
  const user = requireRole(event, "teacher");
  const courseId = uuidParam(event, "courseId");
  const assignmentId = uuidParam(event, "assignmentId");
  const input = await parseBody(event, updateAssignmentSchema);
  return updateAssignment(useDb(event), user, courseId, assignmentId, input);
});
