import { and, eq, isNull, refreshTokens, sql, users, type Db } from "@vible/db";
import {
  REFRESH_RACE_WINDOW_SECONDS,
  REFRESH_TOKEN_TTL_SECONDS,
  type LoginInput,
  type RegisterInput,
  type UserRole,
} from "@vible/shared";
import { base64UrlEncode, bytesToHex } from "../utils/encoding";
import { conflict, notFound, pgErrorCode, PG_UNIQUE_VIOLATION, apiError } from "../utils/errors";
import { signAccessToken } from "../utils/jwt";
import { hashPassword, verifyPassword } from "../utils/password";

export interface UserDto {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  bio: string | null;
  avatarUrl: string | null;
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export function toUserDto(u: UserRow): UserDto {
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

async function issueSession(
  db: Db,
  user: { id: string; role: UserRole; tokenVersion: number },
  secret: string,
): Promise<IssuedSession> {
  const refreshToken = generateRefreshToken();
  await db.insert(refreshTokens).values({
    userId: user.id,
    tokenHash: await hashRefreshToken(refreshToken),
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000),
  });
  return { accessToken: await signAccessToken(user, secret), refreshToken };
}

export async function register(
  db: Db,
  input: RegisterInput,
  secret: string,
): Promise<{ user: UserDto } & IssuedSession> {
  const passwordHash = await hashPassword(input.password);
  let row;
  try {
    [row] = await db
      .insert(users)
      .values({
        email: input.email,
        passwordHash,
        name: input.name ?? input.email.split("@")[0]!,
        role: input.role,
      })
      .returning();
  } catch (e) {
    // BR-01: unique on lower(email).
    if (pgErrorCode(e) === PG_UNIQUE_VIOLATION) {
      throw conflict("EMAIL_TAKEN", "An account with this email already exists.");
    }
    throw e;
  }
  if (!row) throw apiError(500, "INTERNAL", "Could not create the account.");
  return { user: toUserDto(row), ...(await issueSession(db, row, secret)) };
}

export async function login(
  db: Db,
  input: LoginInput,
  secret: string,
): Promise<{ user: UserDto } & IssuedSession> {
  const [row] = await db
    .select()
    .from(users)
    .where(eq(sql`lower(${users.email})`, input.email))
    .limit(1);
  const ok = await verifyPassword(input.password, row?.passwordHash ?? null);
  // One message for "no such account" and "wrong password" (no enumeration).
  if (!row || !ok) throw apiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
  return { user: toUserDto(row), ...(await issueSession(db, row, secret)) };
}

export type RefreshResult =
  | ({ ok: true; user: UserDto } & IssuedSession)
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

  // Rotate atomically: only one of two concurrent requests gets a row back.
  const [rotated] = await db
    .update(refreshTokens)
    .set({ revokedAt: sql`now()` })
    .where(
      and(
        eq(refreshTokens.tokenHash, tokenHash),
        isNull(refreshTokens.revokedAt),
        sql`${refreshTokens.expiresAt} > now()`,
      ),
    )
    .returning({ userId: refreshTokens.userId });

  if (rotated) {
    const [user] = await db.select().from(users).where(eq(users.id, rotated.userId)).limit(1);
    if (!user) return { ok: false, reason: "invalid" };
    return { ok: true, user: toUserDto(user), ...(await issueSession(db, user, secret)) };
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

export async function getProfile(db: Db, userId: string): Promise<UserDto> {
  const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!row) throw notFound("User");
  return toUserDto(row);
}
