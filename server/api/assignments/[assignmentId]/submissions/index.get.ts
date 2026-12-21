import { listSubmissionsForGrading } from "../../../../services/submissions";

export default defineEventHandler((event) => {
  const user = requireRole(event, "teacher");
  return listSubmissionsForGrading(useDb(event), user, uuidParam(event, "assignmentId"));
});
