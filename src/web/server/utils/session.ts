import type { H3Event } from "h3";
import { createDb, type Db } from "../db/client";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_COOKIE,
  REFRESH_COOKIE_PATH,
  REFRESH_TOKEN_TTL_SECONDS,
  SESSION_COOKIE,
  type SessionUser,
  type UserRole,
} from "#shared/auth";
import { uuidSchema } from "#shared/schemas";
import { apiError, forbidden, unauthenticated } from "./errors";

declare module "h3" {
  interface H3EventContext {
    user?: SessionUser;
  }
}

const dbCache = new Map<string, Db>();

/** The Neon HTTP client is stateless, so one instance per URL and isolate is enough. */
export function useDb(event: H3Event): Db {
  const url = useRuntimeConfig(event).databaseUrl;
  if (!url) throw createError({ statusCode: 500, statusMessage: "Database is not configured." });
  let db = dbCache.get(url);
  if (!db) {
    db = createDb(url);
    dbCache.set(url, db);
  }
  return db;
}

export function getJwtSecrets(event: H3Event): { current: string; previous?: string } {
  const config = useRuntimeConfig(event);
  if (!config.jwtSecret) {
    throw createError({ statusCode: 500, statusMessage: "JWT secret is not configured." });
  }
  return { current: config.jwtSecret, previous: config.jwtSecretPrevious || undefined };
}

/** Signed-in user, or 401. */
export function requireUser(event: H3Event): SessionUser {
  const user = event.context.user;
  if (!user) throw unauthenticated();
  return user;
}

/** Signed-in user with exactly this role, or 401 / 403. */
export function requireRole(event: H3Event, role: UserRole): SessionUser {
  const user = requireUser(event);
  if (user.role !== role) {
    throw forbidden(role === "teacher" ? "Only teachers can do this." : "Only students can do this.");
  }
  return user;
}

function cookieOptions(event: H3Event, path: string, maxAge: number) {
  const secure = useRuntimeConfig(event).public.appOrigin.startsWith("https://");
  return { httpOnly: true, secure, sameSite: "lax" as const, path, maxAge };
}

export function setSessionCookies(event: H3Event, accessToken: string, refreshToken: string): void {
  setCookie(event, SESSION_COOKIE, accessToken, cookieOptions(event, "/", ACCESS_TOKEN_TTL_SECONDS));
  setCookie(
    event,
    REFRESH_COOKIE,
    refreshToken,
    cookieOptions(event, REFRESH_COOKIE_PATH, REFRESH_TOKEN_TTL_SECONDS),
  );
}

export function clearSessionCookies(event: H3Event): void {
  setCookie(event, SESSION_COOKIE, "", cookieOptions(event, "/", 0));
  setCookie(event, REFRESH_COOKIE, "", cookieOptions(event, REFRESH_COOKIE_PATH, 0));
}

/** Parses the JSON body or the query with a zod schema; 400 with details on failure. */
export async function parseBody<T>(
  event: H3Event,
  schema: { safeParse(v: unknown): { success: true; data: T } | { success: false; error: { issues: unknown[] } } },
): Promise<T> {
  let raw: unknown;
  try {
    raw = await readBody(event);
  } catch {
    throw apiError(400, "INVALID_BODY", "The request body is not valid JSON.");
  }
  const parsed = schema.safeParse(raw ?? {});
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: "Invalid input.",
      data: { code: "VALIDATION_FAILED", issues: parsed.error.issues },
    });
  }
  return parsed.data;
}

/** A route parameter that must be a UUID. */
export function uuidParam(event: H3Event, name: string): string {
  const value = getRouterParam(event, name);
  if (!value || !uuidSchema.safeParse(value).success) {
    throw apiError(400, "INVALID_ID", `${name} must be a UUID.`);
  }
  return value;
}
