import { listPosts } from "../../../../services/discussions";

export default defineEventHandler((event) => {
  const user = requireUser(event);
  return listPosts(useDb(event), user, uuidParam(event, "courseId"));
});
