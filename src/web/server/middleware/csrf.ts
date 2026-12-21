// ADR-003 section 3. Never add CORS headers to /api/* routes: the preflight
// failure is what stops cross-origin scripts that set the custom header.
export default defineEventHandler((event) => {
  if (!event.path.startsWith("/api/")) return;
  const appOrigin = useRuntimeConfig(event).public.appOrigin;
  const reason = csrfViolation(event.method, (name) => getRequestHeader(event, name), appOrigin);
  if (reason) {
    throw createError({
      statusCode: 403,
      statusMessage: `CSRF check failed: ${reason}`,
      data: { code: "CSRF" },
    });
  }
});
