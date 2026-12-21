import { listContents } from "../../../../services/content";

export default defineEventHandler((event) => {
  const user = requireUser(event);
  return listContents(useDb(event), user, uuidParam(event, "courseId"));
});
