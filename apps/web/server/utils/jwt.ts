import {
  ACCESS_TOKEN_TTL_SECONDS,
  JWT_CLOCK_SKEW_SECONDS,
  JWT_ISSUER,
  USER_ROLES,
  type SessionTokenPayload,
  type UserRole,
} from "@vible/shared";
import { base64ToBytes, base64UrlDecode, base64UrlEncode } from "./encoding";

const enc = new TextEncoder();
const dec = new TextDecoder();

// One imported key per secret and isolate, so rotation (two secrets) works.
const keyCache = new Map<string, Promise<CryptoKey>>();

function getKey(secret: string): Promise<CryptoKey> {
  let key = keyCache.get(secret);
  if (!key) {
    key = crypto.subtle.importKey(
      "raw",
      base64ToBytes(secret) as BufferSource,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign", "verify"],
    );
    keyCache.set(secret, key);
  }
  return key;
}

/** Signs `payload` as an HS256 JWT. */
export async function signHS256(payload: SessionTokenPayload, secret: string): Promise<string> {
  const header = base64UrlEncode(enc.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const body = base64UrlEncode(enc.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign("HMAC", await getKey(secret), enc.encode(`${header}.${body}`));
  return `${header}.${body}.${base64UrlEncode(new Uint8Array(sig))}`;
}

function isPayload(x: unknown): x is SessionTokenPayload {
  if (typeof x !== "object" || x === null) return false;
  const p = x as Record<string, unknown>;
  return (
    typeof p.sub === "string" &&
    typeof p.role === "string" &&
    (USER_ROLES as readonly string[]).includes(p.role) &&
    Number.isInteger(p.v) &&
    typeof p.iat === "number" &&
    typeof p.exp === "number" &&
    typeof p.iss === "string"
  );
}

/**
 * Verifies an HS256 token against one secret (ADR-003 section 1). Returns
 * `null` for anything wrong: shape, algorithm, signature, issuer, time.
 */
export async function verifyHS256(
  token: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<SessionTokenPayload | null> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts as [string, string, string];

    const head = JSON.parse(dec.decode(base64UrlDecode(header))) as { alg?: unknown };
    if (head.alg !== "HS256") return null;

    const valid = await crypto.subtle.verify(
      "HMAC",
      await getKey(secret),
      base64UrlDecode(sig) as BufferSource,
      enc.encode(`${header}.${body}`),
    );
    if (!valid) return null;

    const claims: unknown = JSON.parse(dec.decode(base64UrlDecode(body)));
    if (!isPayload(claims)) return null;
    if (claims.iss !== JWT_ISSUER) return null;
    if (claims.exp + JWT_CLOCK_SKEW_SECONDS < nowSeconds) return null;
    if (claims.iat - JWT_CLOCK_SKEW_SECONDS > nowSeconds) return null;
    return claims;
  } catch {
    return null;
  }
}

/** Tries the current secret, then the previous one (rotation window). */
export async function verifyAccessToken(
  token: string,
  secrets: { current: string; previous?: string },
  nowSeconds?: number,
): Promise<SessionTokenPayload | null> {
  const first = await verifyHS256(token, secrets.current, nowSeconds);
  if (first || !secrets.previous) return first;
  return verifyHS256(token, secrets.previous, nowSeconds);
}

export function signAccessToken(
  user: { id: string; role: UserRole; tokenVersion: number },
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<string> {
  return signHS256(
    {
      sub: user.id,
      role: user.role,
      v: user.tokenVersion,
      iat: nowSeconds,
      exp: nowSeconds + ACCESS_TOKEN_TTL_SECONDS,
      iss: JWT_ISSUER,
    },
    secret,
  );
}
