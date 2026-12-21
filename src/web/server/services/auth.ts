import { and, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { refreshTokens, users } from "../db/schema";
import {
  REFRESH_RACE_WINDOW_SECONDS,
  REFRESH_TOKEN_TTL_SECONDS,
} from "#shared/auth";
import type { User } from "#shared/types/user";
import type { LoginInput, RegisterInput } from "#shared/schemas";
import { base64UrlEncode, bytesToHex } from "../utils/encoding";
import { conflict, notFound, pgErrorCode, PG_UNIQUE_VIOLATION, apiError } from "../utils/errors";
import { signAccessToken } from "../utils/jwt";
import { hashPassword, verifyPassword } from "../utils/password";

type UserRow = Pick<User, "id" | "name" | "email" | "role">;

export function toUserDto(u: UserRow): User {
  return { id: u.id, name: u.name, email: u.email, role: u.role, bio: null, avatarUrl: null };
}

export interface IssuedSession {
  accessToken: string;
  refreshToken: string;
}

/** 32 random bytes (256 bits), base64url. Only its hash is stored. */
export function generateRefreshToken(): string {
  return base64UrlEncode(crypto.getRandomValues(new Uint8Array(32)));
}

export async function hashRefreshToken(raw: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return bytesToHex(new Uint8Array(digest));
}

async function newRefreshToken() {
  const refreshToken = generateRefreshToken();
  return {
    refreshToken,
    tokenHash: await hashRefreshToken(refreshToken),
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000),
  };
}

export async function register(
  db: Db,
  input: RegisterInput,
  secret: string,
): Promise<{ user: User } & IssuedSession> {
  const passwordHash = await hashPassword(input.password);
  const row = {
    id: crypto.randomUUID(),
    email: input.email,
    name: input.name ?? input.email.split("@")[0]!,
    role: input.role,
    tokenVersion: 1,
  };
  const accessToken = await signAccessToken(row, secret);
  const { refreshToken, tokenHash, expiresAt } = await newRefreshToken();
  try {
    await db.batch([
      db.insert(users).values({ ...row, passwordHash }),
      db.insert(refreshTokens).values({ userId: row.id, tokenHash, expiresAt }),
    ]);
  } catch (e) {
    // BR-01: unique on lower(email).
    if (pgErrorCode(e) === PG_UNIQUE_VIOLATION) {
      throw conflict("EMAIL_TAKEN", "An account with this email already exists.");
    }
    throw e;
  }
  return { user: toUserDto(row), accessToken, refreshToken };
}

export async function login(
  db: Db,
  input: LoginInput,
  secret: string,
): Promise<{ user: User } & IssuedSession> {
  const [row] = await db
    .select()
    .from(users)
    .where(eq(sql`lower(${users.email})`, input.email))
    .limit(1);
  const ok = await verifyPassword(input.password, row?.passwordHash ?? null);
  // One message for "no such account" and "wrong password" (no enumeration).
  if (!row || !ok) throw apiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
  const accessToken = await signAccessToken(row, secret);
  const { refreshToken, tokenHash, expiresAt } = await newRefreshToken();
  await db.insert(refreshTokens).values({ userId: row.id, tokenHash, expiresAt });
  return { user: toUserDto(row), accessToken, refreshToken };
}

export type RefreshResult =
  | ({ ok: true; user: User } & IssuedSession)
  /** Unknown or expired token: clear the cookies. */
  | { ok: false; reason: "invalid" }
  /** Two tabs refreshed together: do not revoke, do not clear cookies. */
  | { ok: false; reason: "race" }
  /** A rotated token was replayed: every session of the user was revoked. */
  | { ok: false; reason: "reuse" };

/** ADR-003 section 4.C. */
export async function refreshSession(
  db: Db,
  rawToken: string | undefined,
  secret: string,
): Promise<RefreshResult> {
  if (!rawToken) return { ok: false, reason: "invalid" };
  const tokenHash = await hashRefreshToken(rawToken);

  // Both writes roll back if the replacement cannot be saved. Only the winning
  // request gets a row, and a losing tab follows the existing race check below.
  const next = await newRefreshToken();
  const rotated = db.$with("rotated", { userId: refreshTokens.userId }).as(sql`
    UPDATE refresh_tokens SET revoked_at = now()
    WHERE token_hash = ${tokenHash} AND revoked_at IS NULL AND expires_at > now()
    RETURNING user_id`);
  const replacement = db.$with("replacement", { userId: refreshTokens.userId }).as(sql`
    INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
    SELECT user_id, ${next.tokenHash}, ${next.expiresAt.toISOString()} FROM rotated
    RETURNING user_id`);
  const [user] = await db.with(rotated, replacement)
    .select({ id: users.id, name: users.name, email: users.email, role: users.role, tokenVersion: users.tokenVersion })
    .from(users)
    .innerJoin(replacement, eq(users.id, replacement.userId));

  if (user) {
    return {
      ok: true,
      user: toUserDto(user),
      accessToken: await signAccessToken(user, secret),
      refreshToken: next.refreshToken,
    };
  }

  const [old] = await db
    .select({
      userId: refreshTokens.userId,
      expired: sql<boolean>`${refreshTokens.expiresAt} <= now()`,
      revokedAgeSeconds: sql<number | null>`extract(epoch from (now() - ${refreshTokens.revokedAt}))`,
    })
    .from(refreshTokens)
    .where(eq(refreshTokens.tokenHash, tokenHash))
    .limit(1);

  if (!old || old.expired || old.revokedAgeSeconds === null) return { ok: false, reason: "invalid" };
  if (Number(old.revokedAgeSeconds) < REFRESH_RACE_WINDOW_SECONDS) return { ok: false, reason: "race" };

  // Reuse of a rotated token: revoke every session and bump token_version in
  // one statement (a single statement is atomic on the Neon HTTP driver).
  await db.execute(sql`
    WITH revoked AS (
      UPDATE refresh_tokens SET revoked_at = now()
      WHERE user_id = ${old.userId} AND revoked_at IS NULL
    )
    UPDATE users SET token_version = token_version + 1 WHERE id = ${old.userId}`);
  return { ok: false, reason: "reuse" };
}

/** Revokes the presented refresh token. Unknown tokens are ignored. */
export async function logout(db: Db, rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  await db
    .update(refreshTokens)
    .set({ revokedAt: sql`now()` })
    .where(and(eq(refreshTokens.tokenHash, await hashRefreshToken(rawToken)), isNull(refreshTokens.revokedAt)));
}

export async function getProfile(db: Db, userId: string): Promise<User> {
  const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!row) throw notFound("User");
  return toUserDto(row);
}
