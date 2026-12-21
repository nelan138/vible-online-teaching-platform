import { isError } from "h3";
import { ERROR_CODES } from "#shared/auth";

export default defineNitroPlugin((app) => {
  app.hooks.hook("error", (error, { event }) => {
    // A revoked access cookie can still pass a read-only profile probe until it expires.
    // Drop it before the browser returns to sign-in after a rejected write.
    if (event?.context.user && isError<{ code?: string }>(error) && error.data?.code === ERROR_CODES.SESSION_REVOKED) {
      clearSessionCookies(event);
    }
  });
});
