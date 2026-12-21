import { getProfile } from "../../services/auth";

export default defineEventHandler(async (event) => {
  const user = requireUser(event);
  return getProfile(useDb(event), user.id);
});
