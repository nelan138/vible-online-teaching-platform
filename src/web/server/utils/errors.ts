import { createError } from "h3";
import { ERROR_CODES } from "#shared/auth";

/** An API error. `data.code` is what the client branches on. */
export function apiError(statusCode: number, code: string, message: string) {
  return createError({ statusCode, statusMessage: message, message, data: { code } });
}

export const unauthenticated = () => apiError(401, ERROR_CODES.UNAUTHENTICATED, "Sign in to continue.");
export const sessionRevoked = () => apiError(401, ERROR_CODES.SESSION_REVOKED, "Your session is no longer valid.");
export const forbidden = (message = "You do not have access to this resource.") =>
  apiError(403, "FORBIDDEN", message);
export const notFound = (what = "Resource") => apiError(404, "NOT_FOUND", `${what} not found.`);
export const conflict = (code: string, message: string) => apiError(409, code, message);

/** Postgres SQLSTATE of a failed query, whether or not drizzle wrapped it. */
export function pgErrorCode(e: unknown): string | undefined {
  const err = e as { code?: unknown; cause?: { code?: unknown } } | null;
  const code = err?.code ?? err?.cause?.code;
  return typeof code === "string" ? code : undefined;
}

export const PG_UNIQUE_VIOLATION = "23505";
