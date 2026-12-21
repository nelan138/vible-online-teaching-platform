import { updateContentSchema } from "#shared/schemas";
import { updateContent } from "../../../../services/content";

export default defineEventHandler(async (event) => {
  const user = requireRole(event, "teacher");
  const courseId = uuidParam(event, "courseId");
  const contentId = uuidParam(event, "contentId");
  const input = await parseBody(event, updateContentSchema);
  return updateContent(useDb(event), user, courseId, contentId, input);
});
