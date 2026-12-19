/** ADR-003: constants and types shared by the server and the client. */

export const USER_ROLES = ["student", "teacher"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ENROLLMENT_STATUSES = ["pending", "approved", "rejected"] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];

/** Anti-CSRF custom header (ADR-003 section 3). The only accepted value. */
export const CSRF_HEADER_NAME = "x-requested-with";
export const CSRF_HEADER_VALUE = "XMLHttpRequest";

export const SESSION_COOKIE = "vible_session";
export const REFRESH_COOKIE = "vible_refresh";
/** The refresh cookie is only sent to these routes. */
export const REFRESH_COOKIE_PATH = "/api/auth";

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;
/** Clock skew tolerated when checking `exp` and `iat`. */
export const JWT_CLOCK_SKEW_SECONDS = 30;
export const JWT_ISSUER = "vible";
/** A refresh token revoked less than this long ago is a tab race, not theft. */
export const REFRESH_RACE_WINDOW_SECONDS = 30;

/** Error codes the client branches on (`data.code` of an error response). */
export const ERROR_CODES = {
  REFRESH_RACE: "REFRESH_RACE",
  UNAUTHENTICATED: "UNAUTHENTICATED",
  SESSION_REVOKED: "SESSION_REVOKED",
} as const;

/** Claims in the access token. Deliberately minimal (ADR-003 section 5). */
export interface SessionTokenPayload {
  /** User UUID. */
  sub: string;
  role: UserRole;
  /** `users.token_version` at issuance. */
  v: number;
  iat: number;
  exp: number;
  iss: string;
}

/** What the auth middleware puts on `event.context.user`. */
export interface SessionUser {
  id: string;
  role: UserRole;
  v: number;
}
