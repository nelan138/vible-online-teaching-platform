import { detachContentFile } from "../../../../../../services/content";

export default defineEventHandler(async (event) => {
  const user = requireRole(event, "teacher");
  await detachContentFile(
    useDb(event),
    user,
    uuidParam(event, "courseId"),
    uuidParam(event, "contentId"),
    uuidParam(event, "attachmentId"),
  );
  return sendNoContent(event);
});
