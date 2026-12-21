import { getCourse } from "../../../services/courses";

export default defineEventHandler((event) => {
  const user = requireUser(event);
  return getCourse(useDb(event), user, uuidParam(event, "courseId"));
});
