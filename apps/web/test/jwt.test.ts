import { describe, expect, it } from "vitest";
import { JWT_ISSUER } from "@vible/shared";
import { base64UrlEncode, bytesToBase64 } from "../server/utils/encoding";
import { signAccessToken, signHS256, verifyAccessToken, verifyHS256 } from "../server/utils/jwt";

const secret = bytesToBase64(crypto.getRandomValues(new Uint8Array(32)));
const other = bytesToBase64(crypto.getRandomValues(new Uint8Array(32)));
const user = { id: "6f1c3e0e-0000-4000-8000-000000000001", role: "teacher" as const, tokenVersion: 3 };
const NOW = 1_800_000_000;

const enc = new TextEncoder();
const part = (o: unknown) => base64UrlEncode(enc.encode(JSON.stringify(o)));

describe("HS256 access tokens (ADR-003 section 1)", () => {
  it("round-trips the minimal claims", async () => {
    const token = await signAccessToken(user, secret, NOW);
    expect(await verifyHS256(token, secret, NOW)).toEqual({
      sub: user.id,
      role: "teacher",
      v: 3,
      iat: NOW,
      exp: NOW + 900,
      iss: JWT_ISSUER,
    });
  });

  it("rejects a token signed with another secret", async () => {
    expect(await verifyHS256(await signAccessToken(user, other, NOW), secret, NOW)).toBeNull();
  });

  it("rejects a tampered payload", async () => {
    const [h, , s] = (await signAccessToken(user, secret, NOW)).split(".") as [string, string, string];
    const forged = part({ sub: user.id, role: "student", v: 3, iat: NOW, exp: NOW + 900, iss: "vible" });
    expect(await verifyHS256(`${h}.${forged}.${s}`, secret, NOW)).toBeNull();
  });

  it("rejects alg none and any other algorithm", async () => {
    const body = part({ sub: user.id, role: "teacher", v: 1, iat: NOW, exp: NOW + 900, iss: "vible" });
    expect(await verifyHS256(`${part({ alg: "none", typ: "JWT" })}.${body}.`, secret, NOW)).toBeNull();
    expect(await verifyHS256(`${part({ alg: "HS512", typ: "JWT" })}.${body}.abc`, secret, NOW)).toBeNull();
  });

  it("rejects malformed tokens without throwing", async () => {
    for (const t of ["", "a.b", "a.b.c.d", "!!.@@.##", "e30.e30.e30"]) {
      expect(await verifyHS256(t, secret, NOW)).toBeNull();
    }
  });

  it("allows 30 s of clock skew on exp and iat, and no more", async () => {
    const token = await signAccessToken(user, secret, NOW);
    expect(await verifyHS256(token, secret, NOW + 900 + 30)).not.toBeNull();
    expect(await verifyHS256(token, secret, NOW + 900 + 31)).toBeNull();
    expect(await verifyHS256(token, secret, NOW - 30)).not.toBeNull();
    expect(await verifyHS256(token, secret, NOW - 31)).toBeNull();
  });

  it("rejects another issuer", async () => {
    const token = await signHS256(
      { sub: user.id, role: "teacher", v: 1, iat: NOW, exp: NOW + 900, iss: "someone-else" },
      secret,
    );
    expect(await verifyHS256(token, secret, NOW)).toBeNull();
  });

  it("rejects an unknown role claim", async () => {
    const token = await signHS256(
      { sub: user.id, role: "admin" as never, v: 1, iat: NOW, exp: NOW + 900, iss: "vible" },
      secret,
    );
    expect(await verifyHS256(token, secret, NOW)).toBeNull();
  });

  it("accepts the previous secret during rotation", async () => {
    const old = await signAccessToken(user, other, NOW);
    expect(await verifyAccessToken(old, { current: secret, previous: other }, NOW)).not.toBeNull();
    expect(await verifyAccessToken(old, { current: secret }, NOW)).toBeNull();
  });
});
