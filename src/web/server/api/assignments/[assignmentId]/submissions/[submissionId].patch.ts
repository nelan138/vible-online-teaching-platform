import { gradeSubmissionSchema } from "#shared/schemas";
import { gradeSubmission } from "../../../../services/submissions";

export default defineEventHandler(async (event) => {
  const user = requireRole(event, "teacher");
  const assignmentId = uuidParam(event, "assignmentId");
  const submissionId = uuidParam(event, "submissionId");
  const input = await parseBody(event, gradeSubmissionSchema);
  return gradeSubmission(useDb(event), user, assignmentId, submissionId, input);
});
