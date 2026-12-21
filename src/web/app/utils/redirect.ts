/** A same-origin relative path, or the dashboard. Blocks `//host`, `/\host` and absolute URLs. */
export function safeRedirect(value: unknown): string {
   const fallback = "/user/dashboard";
   if (typeof value !== "string" || !/^\/(?![/\\])/.test(value) || /[\r\n\t]/.test(value)) return fallback;
   // Account routes redirect signed-in users again, so never redirect back to them.
   const path = new URL(value, "https://vible.invalid").pathname;
   if (path.startsWith("//") || /^\/account(?:\/|$)/i.test(path)) return fallback;
   return value;
}
