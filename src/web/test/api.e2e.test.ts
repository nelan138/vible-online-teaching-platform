/**
 * PA4 F01, NFR-02 and NFR-07 session and credential checks.
 *
 * They need a running server with a migrated database and the local R2 bucket:
 *
 *   pnpm dev          # only with an isolated test database and bucket
 *   E2E_BASE_URL=http://localhost:3000 pnpm test:e2e
 *
 * Use a disposable local server. Each run registers fresh
 * accounts with random emails, so it can be repeated against the same database.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { ORIGIN, Client, signUp, type Account } from "./http";

const run = crypto.randomUUID();

describe("API authentication", () => {
  let student: Account;
  let teacher: Account;
  beforeAll(async () => {
    student = await signUp("student", "student");
    teacher = await signUp("teacher", "teacher");
  }, 20_000);

  describe("CSRF and CORS (ADR-003 section 3)", () => {
    const anon = new Client();
    const login = { email: "x@e2e.test", password: "whatever-password" };

    it("rejects an unsafe request without the custom header", async () => {
      const r = await anon.req("POST", "/api/auth/login", { json: login, csrf: false, headers: { Origin: ORIGIN } });
      expect(r.status).toBe(403);
    });

    it("rejects a foreign Origin, Sec-Fetch-Site and a missing Origin/Referer", async () => {
      const h = { "X-Requested-With": "XMLHttpRequest" };
      expect((await anon.req("POST", "/api/auth/login", { json: login, csrf: false, headers: { ...h, Origin: "https://evil.test" } })).status).toBe(403);
      expect((await anon.req("POST", "/api/auth/login", { json: login, csrf: false, headers: { ...h, Origin: ORIGIN, "Sec-Fetch-Site": "cross-site" } })).status).toBe(403);
      expect((await anon.req("POST", "/api/auth/login", { json: login, csrf: false, headers: h })).status).toBe(403);
    });

    it("falls back to Referer when Origin is absent", async () => {
      const r = await anon.req("POST", "/api/auth/login", {
        json: login,
        csrf: false,
        headers: { "X-Requested-With": "XMLHttpRequest", Referer: `${ORIGIN}/login` },
      });
      expect(r.status).toBe(401); // passed CSRF, wrong credentials
    });

    it("never sends CORS headers", async () => {
      const r = await anon.req("GET", "/api/health");
      expect([...r.headers.keys()].filter((k) => k.startsWith("access-control-"))).toEqual([]);
    });
  });

  describe("auth", () => {
    it("registers with a unique email regardless of case and validates input", async () => {
      const dup = await new Client().req("POST", "/api/auth/register", {
        json: { email: student.email.toUpperCase(), password: "correct horse battery", role: "student" },
      });
      expect(dup.status).toBe(409);
      expect(dup.body.data.code).toBe("EMAIL_TAKEN");
      const weak = await new Client().req("POST", "/api/auth/register", {
        json: { email: `weak-${run}@e2e.test`, password: "short", role: "student" },
      });
      expect(weak.status).toBe(400);
      const badRole = await new Client().req("POST", "/api/auth/register", {
        json: { email: `role-${run}@e2e.test`, password: "correct horse battery", role: "admin" },
      });
      expect(badRole.status).toBe(400);
    });

    it("sets HttpOnly SameSite=Lax cookies with the right scope and lifetime", async () => {
      const r = await fetch(`${ORIGIN}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest", Origin: ORIGIN },
        body: JSON.stringify({ email: teacher.email, password: "correct horse battery" }),
      });
      expect(r.status).toBe(200);
      const [session, refresh] = [
        r.headers.getSetCookie().find((c) => c.startsWith("vible_session="))!,
        r.headers.getSetCookie().find((c) => c.startsWith("vible_refresh="))!,
      ];
      for (const c of [session, refresh]) {
        expect(c).toMatch(/HttpOnly/i);
        expect(c).toMatch(/SameSite=Lax/i);
        if (ORIGIN.startsWith("https://")) expect(c).toMatch(/; Secure/i);
      }
      expect(session).toMatch(/Path=\/;/i);
      expect(session).toMatch(/Max-Age=900/);
      expect(refresh).toMatch(/Path=\/api\/auth/i);
      expect(refresh).toMatch(/Max-Age=604800/);
      const body = await r.json();
      expect(JSON.stringify(body)).not.toMatch(/password|hash|correct horse battery/i);
    });

    it("answers wrong password and unknown email identically", async () => {
      const a = await new Client().req("POST", "/api/auth/login", { json: { email: student.email, password: "wrong-password!" } });
      const b = await new Client().req("POST", "/api/auth/login", { json: { email: `nobody-${run}@e2e.test`, password: "wrong-password!" } });
      expect(a.status).toBe(401);
      expect(b.status).toBe(401);
      expect(a.body.message).toBe(b.body.message);
    });

    it("identifies the signed-in student and returns 401 without a session", async () => {
      const me = await student.c.req("GET", "/api/auth/me");
      expect(me.status).toBe(200);
      expect(me.body).toMatchObject({ email: student.email, role: "student" });
      expect((await new Client().req("GET", "/api/auth/me")).status).toBe(401);
    });

    it("rejects a forged or tampered session cookie", async () => {
      const forged = new Client();
      forged.setCookie("vible_session", "eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0.");
      expect((await forged.req("GET", "/api/auth/me")).status).toBe(401);
      const tampered = new Client();
      const real = student.c.cookie("vible_session")!;
      tampered.setCookie("vible_session", real.slice(0, -2) + (real.endsWith("AA") ? "BB" : "AA"));
      expect((await tampered.req("GET", "/api/auth/me")).status).toBe(401);
    });
  });

  describe("session lifecycle", () => {
    it("refresh rotates the token; a replay within 30 s is a race, not theft", async () => {
      const c = new Client();
      await c.req("POST", "/api/auth/login", { json: { email: student.email, password: "correct horse battery" } });
      const first = c.cookie("vible_refresh")!;
      const rotated = await c.req("POST", "/api/auth/refresh");
      expect(rotated.status).toBe(200);
      expect(c.cookie("vible_refresh")).not.toBe(first);

      const replay = new Client();
      replay.setCookie("vible_refresh", first, "/api/auth");
      const race = await replay.req("POST", "/api/auth/refresh");
      expect(race.status).toBe(401);
      expect(race.body.data.code).toBe("REFRESH_RACE");
      // Nothing was revoked: the winner's new token still works.
      expect((await c.req("POST", "/api/auth/refresh")).status).toBe(200);
    });

    it("two simultaneous refreshes with one token: exactly one wins", async () => {
      const c = new Client();
      await c.req("POST", "/api/auth/login", { json: { email: student.email, password: "correct horse battery" } });
      const token = c.cookie("vible_refresh")!;
      const twin = (): Client => {
        const t = new Client();
        t.setCookie("vible_refresh", token, "/api/auth");
        return t;
      };
      const [a, b] = await Promise.all([twin().req("POST", "/api/auth/refresh"), twin().req("POST", "/api/auth/refresh")]);
      expect([a.status, b.status].sort()).toEqual([200, 401]);
      const loser = a.status === 401 ? a : b;
      expect(loser.body.data.code).toBe("REFRESH_RACE");
    });

    it("the refresh cookie is not sent to ordinary routes", async () => {
      const c = new Client();
      await c.req("POST", "/api/auth/login", { json: { email: student.email, password: "correct horse battery" } });
      const only = new Client();
      only.setCookie("vible_refresh", c.cookie("vible_refresh")!, "/api/auth");
      expect((await only.req("GET", "/api/auth/me")).status).toBe(401);
    });

    it("reusing a rotated token after 30 s revokes every session (reuse detection)", async () => {
      const { c: victim } = await signUp("student", "rotated");
      const stolen = victim.cookie("vible_refresh")!;
      const staleAccess = victim.cookie("vible_session")!;
      expect((await victim.req("POST", "/api/auth/refresh")).status).toBe(200);

      await new Promise((r) => setTimeout(r, 31_000));

      const thief = new Client();
      thief.setCookie("vible_refresh", stolen, "/api/auth");
      const r = await thief.req("POST", "/api/auth/refresh");
      expect(r.status).toBe(401);
      expect(r.body.data.code).toBe("SESSION_REVOKED");

      // The victim's current refresh token is dead too.
      expect((await victim.req("POST", "/api/auth/refresh")).status).toBe(401);

      // An access token issued before the revocation can still read (<= 15 min)
      // but cannot write: every mutation re-checks token_version.
      const old = new Client();
      old.setCookie("vible_session", staleAccess);
      expect((await old.req("GET", "/api/auth/me")).status).toBe(200);
      const write = await old.req("POST", "/api/enrollments", { json: { inviteCode: "NOSUCHCD" } });
      expect(write.status).toBe(401);
      expect(write.body.data.code).toBe("SESSION_REVOKED");
      expect(old.cookie("vible_session")).toBeUndefined();
      expect((await old.req("GET", "/api/auth/me")).status).toBe(401);
    }, 60_000);

    it("logout revokes the refresh token and clears the cookies", async () => {
      const c = new Client();
      await c.req("POST", "/api/auth/login", { json: { email: teacher.email, password: "correct horse battery" } });
      const token = c.cookie("vible_refresh")!;
      expect((await c.req("POST", "/api/auth/logout")).status).toBe(204);
      expect(c.cookie("vible_session")).toBeUndefined();
      expect(c.cookie("vible_refresh")).toBeUndefined();
      const again = new Client();
      again.setCookie("vible_refresh", token, "/api/auth");
      expect((await again.req("POST", "/api/auth/refresh")).status).toBe(401);
    });
  });
});
