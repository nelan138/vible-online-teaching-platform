import { createContentSchema } from "#shared/schemas";
import { createContent } from "../../../../services/content";

export default defineEventHandler(async (event) => {
  const user = requireRole(event, "teacher");
  const courseId = uuidParam(event, "courseId");
  const input = await parseBody(event, createContentSchema);
  const content = await createContent(useDb(event), user, courseId, input);
  setResponseStatus(event, 201);
  return content;
});
