import { deletePost } from "../../../../services/discussions";

export default defineEventHandler(async (event) => {
  const user = requireUser(event);
  await deletePost(useDb(event), user, uuidParam(event, "courseId"), uuidParam(event, "postId"));
  return sendNoContent(event);
});
