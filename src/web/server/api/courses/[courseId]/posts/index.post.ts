import { createPostSchema } from "#shared/schemas";
import { createPost } from "../../../../services/discussions";

export default defineEventHandler(async (event) => {
  const user = requireUser(event);
  const courseId = uuidParam(event, "courseId");
  const input = await parseBody(event, createPostSchema);
  const post = await createPost(useDb(event), user, courseId, input);
  setResponseStatus(event, 201);
  return post;
});
