import { REFRESH_COOKIE } from "#shared/auth";
import { logout } from "../../services/auth";

export default defineEventHandler(async (event) => {
  await logout(useDb(event), getCookie(event, REFRESH_COOKIE));
  clearSessionCookies(event);
  return sendNoContent(event);
});
