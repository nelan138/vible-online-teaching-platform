import { CSRF_HEADER_NAME, CSRF_HEADER_VALUE } from "@vible/shared";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * ADR-003 section 3. Returns the reason a request must be rejected, or `null`
 * when it passes. `headers` is a case-insensitive lookup.
 */
export function csrfViolation(
  method: string,
  header: (name: string) => string | undefined,
  appOrigin: string,
): string | null {
  if (SAFE_METHODS.has(method.toUpperCase())) return null;

  if (header(CSRF_HEADER_NAME) !== CSRF_HEADER_VALUE) return "missing custom header";

  const fetchSite = header("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin") return "sec-fetch-site";

  const origin = header("origin");
  if (origin) return origin === appOrigin ? null : "origin";

  const referer = header("referer");
  let refererOrigin: string | undefined;
  try {
    refererOrigin = referer ? new URL(referer).origin : undefined;
  } catch {
    refererOrigin = undefined;
  }
  return refererOrigin === appOrigin ? null : "referer";
}
