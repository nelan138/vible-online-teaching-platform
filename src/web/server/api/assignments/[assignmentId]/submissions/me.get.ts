import { getOwnSubmission } from "../../../../services/submissions";

export default defineEventHandler(async (event) => {
  const user = requireRole(event, "student");
  return (await getOwnSubmission(useDb(event), user, uuidParam(event, "assignmentId"))) ?? null;
});
