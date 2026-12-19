/** A same-origin relative path, or the dashboard. Blocks `//host`, `/\host` and absolute URLs. */
export function safeRedirect(value: unknown): string {
   return typeof value === "string" && /^\/(?![/\\])/.test(value) ? value : "/user/dashboard";
}
