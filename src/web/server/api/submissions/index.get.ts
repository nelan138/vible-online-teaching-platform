import { listOwnSubmissions } from "../../services/submissions";

export default defineEventHandler((event) => {
  const user = requireRole(event, "student");
  return listOwnSubmissions(useDb(event), user);
});
