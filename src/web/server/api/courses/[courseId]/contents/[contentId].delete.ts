import { deleteContent } from "../../../../services/content";

export default defineEventHandler(async (event) => {
  const user = requireRole(event, "teacher");
  await deleteContent(useDb(event), user, uuidParam(event, "courseId"), uuidParam(event, "contentId"));
  return sendNoContent(event);
});
