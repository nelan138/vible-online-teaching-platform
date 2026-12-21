import { listAssignments } from "../../../../services/content";

export default defineEventHandler((event) => {
  const user = requireUser(event);
  return listAssignments(useDb(event), user, uuidParam(event, "courseId"));
});
