import { listCourseParticipants } from "../../../services/enrollments";

export default defineEventHandler((event) => {
  const user = requireUser(event);
  return listCourseParticipants(useDb(event), user, uuidParam(event, "courseId"));
});
