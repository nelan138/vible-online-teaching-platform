import { getAssignment } from "../../../../services/content";

export default defineEventHandler((event) => {
  const user = requireUser(event);
  return getAssignment(useDb(event), user, uuidParam(event, "courseId"), uuidParam(event, "assignmentId"));
});
