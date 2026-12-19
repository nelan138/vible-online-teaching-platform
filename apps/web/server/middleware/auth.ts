import { SESSION_COOKIE } from "@vible/shared";

// Attaches `event.context.user` when the session cookie holds a valid token.
// It never rejects: routes call requireUser / requireRole, so public routes
// (register, login, refresh) stay reachable without a session.
export default defineEventHandler(async (event) => {
  if (!event.path.startsWith("/api/")) return;
  const token = getCookie(event, SESSION_COOKIE);
  if (!token) return;
  const claims = await verifyAccessToken(token, getJwtSecrets(event));
  if (claims) event.context.user = { id: claims.sub, role: claims.role, v: claims.v };
});
