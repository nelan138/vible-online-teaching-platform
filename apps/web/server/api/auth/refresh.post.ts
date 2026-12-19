import { ERROR_CODES, REFRESH_COOKIE } from "@vible/shared";
import { refreshSession } from "../../services/auth";

// ADR-003 section 4.C. Public: it is how an expired session is renewed.
export default defineEventHandler(async (event) => {
  const result = await refreshSession(
    useDb(event),
    getCookie(event, REFRESH_COOKIE),
    getJwtSecrets(event).current,
  );
  if (result.ok) {
    setSessionCookies(event, result.accessToken, result.refreshToken);
    return { user: result.user };
  }
  if (result.reason === "race") {
    // The winning request already set fresh cookies; leave them alone.
    throw apiError(401, ERROR_CODES.REFRESH_RACE, "Another tab refreshed the session. Retry.");
  }
  clearSessionCookies(event);
  if (result.reason === "reuse") {
    throw apiError(401, ERROR_CODES.SESSION_REVOKED, "This session was revoked. Sign in again.");
  }
  throw unauthenticated();
});
