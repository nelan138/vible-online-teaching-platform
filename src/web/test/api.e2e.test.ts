/**
 * End-to-end API checks (ADR-003, NFR-02, NFR-06, NFR-08, BR-01..BR-09).
 *
 * They need a running server with a migrated database and the local R2 bucket:
 *
 *   pnpm dev          # in one terminal
 *   E2E_BASE_URL=http://localhost:3000 pnpm test:e2e
 *
 * Use a disposable local server. Each run registers fresh
 * accounts with random emails, so it can be repeated against the same database.
 */
import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES } from "#shared/upload";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const ORIGIN = new URL(BASE).origin;
const run = Math.random().toString(36).slice(2, 8);

interface Res<T = unknown> {
  status: number;
  headers: Headers;
  body: T;
  bytes: Uint8Array;
}

/** A browser stand-in: keeps cookies per path and sends the headers the client adds. */
class Client {
  private jar = new Map<string, { value: string; path: string }>();

  cookie(name: string) {
    return this.jar.get(name)?.value;
  }

  setCookie(name: string, value: string, path = "/") {
    this.jar.set(name, { value, path });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async req<T = any>(
    method: string,
    path: string,
    opts: { json?: unknown; raw?: Uint8Array; headers?: Record<string, string>; csrf?: boolean } = {},
  ): Promise<Res<T>> {
    const headers: Record<string, string> = { ...opts.headers };
    if (opts.csrf !== false) {
      headers["X-Requested-With"] = "XMLHttpRequest";
      headers.Origin = ORIGIN;
    }
    const cookies = [...this.jar.entries()]
      .filter(([, c]) => path.startsWith(c.path))
      .map(([n, c]) => `${n}=${c.value}`);
    if (cookies.length) headers.Cookie = cookies.join("; ");
    let body: BodyInit | undefined;
    if (opts.json !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(opts.json);
    } else if (opts.raw) {
      body = opts.raw as unknown as BodyInit;
    }
    const res = await fetch(BASE + path, { method, headers, body });
    for (const line of res.headers.getSetCookie()) {
      const [pair, ...attrs] = line.split(";").map((s) => s.trim());
      const eq = pair!.indexOf("=");
      const name = pair!.slice(0, eq);
      const value = pair!.slice(eq + 1);
      const attr = (k: string) => attrs.find((a) => a.toLowerCase().startsWith(`${k}=`))?.split("=")[1];
      if (attr("max-age") === "0" || value === "") this.jar.delete(name);
      else this.jar.set(name, { value, path: attr("path") ?? "/" });
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      /* not JSON */
    }
    return { status: res.status, headers: res.headers, body: parsed as T, bytes };
  }

  /** Uploads the raw bytes the way the real client will (ADR-004 section 1). */
  upload(method: "PUT", path: string, bytes: Uint8Array, name: string, type: string) {
    return this.req(method, path, {
      raw: bytes,
      headers: { "Content-Type": type, "X-File-Name": encodeURIComponent(name) },
    });
  }
}

const PDF_TYPE = "application/pdf";
const pdf = (size = 2048, fill = 0x41) => {
  const b = new Uint8Array(size).fill(fill);
  b.set([0x25, 0x50, 0x44, 0x46, 0x2d]);
  return b;
};

async function signUp(role: "teacher" | "student", tag: string) {
  const c = new Client();
  const email = `${tag}-${run}@e2e.test`;
  const res = await c.req("POST", "/api/auth/register", {
    json: { email, password: "correct horse battery", role, name: `${tag} ${run}` },
  });
  expect(res.status).toBe(201);
  return { c, email, id: res.body.user.id as string };
}

describe("API end to end", () => {
  const ctx = {} as {
    t: Awaited<ReturnType<typeof signUp>>;
    t2: Awaited<ReturnType<typeof signUp>>;
    s1: Awaited<ReturnType<typeof signUp>>;
    s2: Awaited<ReturnType<typeof signUp>>;
    courseId: string;
    inviteCode: string;
    fileId: string;
    assignmentId: string;
    submissionId: string;
    pastAssignmentId: string;
  };

  it("creates the accounts (BR-01)", async () => {
    ctx.t = await signUp("teacher", "t1");
    ctx.t2 = await signUp("teacher", "t2");
    ctx.s1 = await signUp("student", "s1");
    ctx.s2 = await signUp("student", "s2");
  });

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
        json: { email: ctx.s1.email.toUpperCase(), password: "correct horse battery", role: "student" },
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
      const r = await fetch(`${BASE}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest", Origin: ORIGIN },
        body: JSON.stringify({ email: ctx.s2.email, password: "correct horse battery" }),
      });
      expect(r.status).toBe(200);
      const [session, refresh] = [
        r.headers.getSetCookie().find((c) => c.startsWith("vible_session="))!,
        r.headers.getSetCookie().find((c) => c.startsWith("vible_refresh="))!,
      ];
      for (const c of [session, refresh]) {
        expect(c).toMatch(/HttpOnly/i);
        expect(c).toMatch(/SameSite=Lax/i);
      }
      expect(session).toMatch(/Path=\/;/i);
      expect(session).toMatch(/Max-Age=900/);
      expect(refresh).toMatch(/Path=\/api\/auth/i);
      expect(refresh).toMatch(/Max-Age=604800/);
      const body = await r.json();
      expect(JSON.stringify(body)).not.toMatch(/password|hash/i);
    });

    it("answers wrong password and unknown email identically", async () => {
      const a = await new Client().req("POST", "/api/auth/login", { json: { email: ctx.s1.email, password: "wrong-password!" } });
      const b = await new Client().req("POST", "/api/auth/login", { json: { email: `nobody-${run}@e2e.test`, password: "wrong-password!" } });
      expect(a.status).toBe(401);
      expect(b.status).toBe(401);
      expect(a.body.message).toBe(b.body.message);
    });

    it("returns the profile on /me and 401 without a session", async () => {
      const me = await ctx.s1.c.req("GET", "/api/auth/me");
      expect(me.status).toBe(200);
      expect(me.body).toMatchObject({ email: ctx.s1.email, role: "student" });
      expect((await new Client().req("GET", "/api/auth/me")).status).toBe(401);
    });

    it("rejects a forged or tampered session cookie", async () => {
      const forged = new Client();
      forged.setCookie("vible_session", "eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0.");
      expect((await forged.req("GET", "/api/auth/me")).status).toBe(401);
      const tampered = new Client();
      const real = ctx.s1.c.cookie("vible_session")!;
      tampered.setCookie("vible_session", real.slice(0, -2) + (real.endsWith("AA") ? "BB" : "AA"));
      expect((await tampered.req("GET", "/api/auth/me")).status).toBe(401);
    });
  });

  describe("courses and enrollment (BR-02, BR-03, BR-04)", () => {
    it("only teachers create and list courses", async () => {
      expect((await ctx.s1.c.req("POST", "/api/courses", { json: { name: "Nope" } })).status).toBe(403);
      expect((await new Client().req("POST", "/api/courses", { json: { name: "Nope" } })).status).toBe(401);
      expect((await ctx.t.c.req("POST", "/api/courses", { json: { name: "  " } })).status).toBe(400);
      const created = await ctx.t.c.req("POST", "/api/courses", { json: { name: "Software Engineering", description: "SE" } });
      expect(created.status).toBe(201);
      expect(created.body).toMatchObject({ name: "Software Engineering", teacherId: ctx.t.id });
      ctx.courseId = created.body.id;
      ctx.inviteCode = created.body.inviteCode;
      expect(ctx.inviteCode).toMatch(/^[A-Z0-9]{8}$/);
      const list = await ctx.t.c.req("GET", "/api/courses");
      expect(list.body.map((c: { id: string }) => c.id)).toContain(ctx.courseId);
      expect((await ctx.s1.c.req("GET", "/api/courses")).status).toBe(403);
    });

    it("a teacher cannot read or change another teacher's course", async () => {
      expect((await ctx.t2.c.req("GET", `/api/courses/${ctx.courseId}`)).status).toBe(403);
      expect((await ctx.t2.c.req("PATCH", `/api/courses/${ctx.courseId}`, { json: { name: "Mine now" } })).status).toBe(403);
      expect((await ctx.t2.c.req("DELETE", `/api/courses/${ctx.courseId}`)).status).toBe(403);
      expect((await ctx.t2.c.req("GET", `/api/courses/${ctx.courseId}/enrollments`)).status).toBe(403);
    });

    it("renames a course", async () => {
      const r = await ctx.t.c.req("PATCH", `/api/courses/${ctx.courseId}`, { json: { name: "SE 101" } });
      expect(r.body.name).toBe("SE 101");
    });

    it("enrolls by invite code: pending, duplicate blocked, no access until approved", async () => {
      expect((await ctx.t.c.req("POST", "/api/enrollments", { json: { inviteCode: ctx.inviteCode } })).status).toBe(403);
      expect((await ctx.s1.c.req("POST", "/api/enrollments", { json: { inviteCode: "NOSUCHCD" } })).status).toBe(404);
      const r = await ctx.s1.c.req("POST", "/api/enrollments", { json: { inviteCode: ctx.inviteCode.toLowerCase() } });
      expect(r.status).toBe(201);
      expect(r.body).toMatchObject({ status: "pending", enrolledAt: null, studentId: ctx.s1.id });
      const dup = await ctx.s1.c.req("POST", "/api/enrollments", { json: { inviteCode: ctx.inviteCode } });
      expect(dup.status).toBe(409);
      expect((await ctx.s1.c.req("GET", `/api/courses/${ctx.courseId}`)).status).toBe(403);
      expect((await ctx.s1.c.req("GET", `/api/courses/${ctx.courseId}/contents`)).status).toBe(403);
    });

    it("a student cannot review enrollments; the teacher approves and rejects", async () => {
      await ctx.s2.c.req("POST", "/api/enrollments", { json: { inviteCode: ctx.inviteCode } });
      const asStudent = await ctx.s1.c.req("PATCH", `/api/courses/${ctx.courseId}/enrollments/${ctx.s1.id}`, { json: { status: "approved" } });
      expect(asStudent.status).toBe(403);
      const list = await ctx.t.c.req("GET", `/api/courses/${ctx.courseId}/enrollments`);
      expect(list.body).toHaveLength(2);
      const approved = await ctx.t.c.req("PATCH", `/api/courses/${ctx.courseId}/enrollments/${ctx.s1.id}`, { json: { status: "approved" } });
      expect(approved.body.status).toBe("approved");
      expect(approved.body.enrolledAt).toEqual(expect.any(String));
      const again = await ctx.t.c.req("PATCH", `/api/courses/${ctx.courseId}/enrollments/${ctx.s1.id}`, { json: { status: "rejected" } });
      expect(again.status).toBe(409);
      const rejected = await ctx.t.c.req("PATCH", `/api/courses/${ctx.courseId}/enrollments/${ctx.s2.id}`, { json: { status: "rejected" } });
      expect(rejected.body.status).toBe("rejected");
    });

    it("only members see the invite code and approved participants, and only the owner sees requests", async () => {
      const mine = await ctx.s1.c.req("GET", `/api/courses/${ctx.courseId}`);
      expect(mine.status).toBe(200);
      expect(mine.body.inviteCode).toBe(ctx.inviteCode);
      const path = `/api/courses/${ctx.courseId}/participants`;
      const participants = await ctx.s1.c.req("GET", path);
      expect(participants.body).toEqual([{ studentId: ctx.s1.id, studentName: expect.any(String) }]);
      expect((await ctx.s2.c.req("GET", path)).status).toBe(403);
      expect((await ctx.s1.c.req("GET", `/api/courses/${ctx.courseId}/enrollments`)).status).toBe(403);
      expect((await ctx.s2.c.req("GET", `/api/courses/${ctx.courseId}`)).status).toBe(403);
      const enrollments = await ctx.s1.c.req("GET", "/api/enrollments");
      expect(enrollments.body[0]).toMatchObject({ courseId: ctx.courseId, status: "approved" });
    });
  });

  describe("uploads and materials (BR-05, BR-06, NFR-08)", () => {
    const up = (c: Client, bytes: Uint8Array, name: string, type: string) =>
      c.upload("PUT", `/api/courses/${ctx.courseId}/attachments`, bytes, name, type);

    it("accepts an allowed file and stores its metadata", async () => {
      const r = await up(ctx.t.c, pdf(5000), "Bài giảng 1.pdf", PDF_TYPE);
      expect(r.status).toBe(201);
      expect(r.body).toMatchObject({ name: "Bài giảng 1.pdf", mimeType: PDF_TYPE, sizeBytes: 5000 });
      expect(r.body.storageKey).toMatch(new RegExp(`^courses/${ctx.courseId}/attachments/[0-9a-f-]{36}\\.bin$`));
      expect(r.body.storageKey).not.toContain("Bài");
      ctx.fileId = r.body.id;
    });

    it("round-trips a UTF-8 course attachment", async () => {
      const bytes = new TextEncoder().encode("Bài giảng");
      const file = await up(ctx.t.c, bytes, "lesson.txt", "text/plain");
      expect(file.status).toBe(201);
      expect((await ctx.t.c.req("GET", `/api/attachments/${file.body.id}`)).bytes).toEqual(bytes);
    });

    it("rejects an empty file, a disallowed type, a mismatch and an oversize file", async () => {
      expect((await up(ctx.t.c, new Uint8Array(0), "a.pdf", PDF_TYPE)).status).toBe(400);
      expect((await up(ctx.t.c, new Uint8Array([0x4d, 0x5a, 0x90, 0, 1, 2]), "a.exe", "application/x-msdownload")).status).toBe(415);
      expect((await up(ctx.t.c, new Uint8Array([0x4d, 0x5a, 0x90, 0, 1, 2]), "a.pdf", PDF_TYPE)).status).toBe(415);
      expect((await up(ctx.t.c, pdf(100), "a.png", PDF_TYPE)).status).toBe(415);
      expect((await up(ctx.t.c, pdf(MAX_UPLOAD_BYTES + 1), "big.pdf", PDF_TYPE)).status).toBe(413);
    });

    it("accepts a file of exactly 20 MiB", async () => {
      const r = await up(ctx.t.c, pdf(MAX_UPLOAD_BYTES), "max.pdf", PDF_TYPE);
      expect(r.status).toBe(201);
      expect(r.body.sizeBytes).toBe(MAX_UPLOAD_BYTES);
    }, 60_000);

    it("only the course teacher uploads", async () => {
      expect((await up(ctx.s1.c, pdf(100), "a.pdf", PDF_TYPE)).status).toBe(403);
      expect((await up(ctx.t2.c, pdf(100), "a.pdf", PDF_TYPE)).status).toBe(403);
      expect((await up(new Client(), pdf(100), "a.pdf", PDF_TYPE)).status).toBe(401);
    });

    it("publishes a material with the file; only members read it", async () => {
      expect((await ctx.s1.c.req("POST", `/api/courses/${ctx.courseId}/contents`, { json: { name: "Week 1" } })).status).toBe(403);
      const stolen = await ctx.t2.c.req("POST", `/api/courses/${ctx.courseId}/contents`, { json: { name: "x", attachmentIds: [ctx.fileId] } });
      expect(stolen.status).toBe(403);
      const unknown = await ctx.t.c.req("POST", `/api/courses/${ctx.courseId}/contents`, {
        json: { name: "x", attachmentIds: ["00000000-0000-4000-8000-000000000000"] },
      });
      expect(unknown.status).toBe(400);
      const r = await ctx.t.c.req("POST", `/api/courses/${ctx.courseId}/contents`, {
        json: { name: "Week 1", description: "Intro", attachmentIds: [ctx.fileId] },
      });
      expect(r.status).toBe(201);
      expect(r.body.files).toHaveLength(1);
      const reuse = await ctx.t.c.req("POST", `/api/courses/${ctx.courseId}/contents`, {
        json: { name: "Again", attachmentIds: [ctx.fileId] },
      });
      expect(reuse.status).toBe(400); // a file belongs to one item
      expect((await ctx.s1.c.req("GET", `/api/courses/${ctx.courseId}/contents`)).body).toHaveLength(1);
      expect((await ctx.s2.c.req("GET", `/api/courses/${ctx.courseId}/contents`)).status).toBe(403);
    });

    it("downloads with RFC 6266 headers for members only", async () => {
      const r = await ctx.s1.c.req("GET", `/api/attachments/${ctx.fileId}`);
      expect(r.status).toBe(200);
      expect(r.headers.get("x-content-type-options")).toBe("nosniff");
      expect(r.headers.get("content-type")).toBe(PDF_TYPE);
      const disp = r.headers.get("content-disposition")!;
      expect(disp).toMatch(/^attachment; filename="[^"]*"; filename\*=UTF-8''/);
      expect(decodeURIComponent(disp.split("filename*=UTF-8''")[1]!)).toBe("Bài giảng 1.pdf");
      expect(r.bytes).toEqual(pdf(5000));
      expect((await ctx.s2.c.req("GET", `/api/attachments/${ctx.fileId}`)).status).toBe(403);
      expect((await ctx.t2.c.req("GET", `/api/attachments/${ctx.fileId}`)).status).toBe(403);
      expect((await new Client().req("GET", `/api/attachments/${ctx.fileId}`)).status).toBe(401);
    });
  });

  describe("assignments, submissions and grading (BR-07, BR-08, BR-09)", () => {
    const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
    const submit = (c: Client, assignmentId: string, bytes = pdf(1000), name = "hw.pdf") =>
      c.upload("PUT", `/api/assignments/${assignmentId}/submissions/me`, bytes, name, PDF_TYPE);

    it("only the teacher creates assignments", async () => {
      const body = { name: "HW1", description: "d", dueDate: inHours(1), allowLate: false };
      expect((await ctx.s1.c.req("POST", `/api/courses/${ctx.courseId}/assignments`, { json: body })).status).toBe(403);
      expect((await ctx.t.c.req("POST", `/api/courses/${ctx.courseId}/assignments`, { json: { ...body, dueDate: "tomorrow" } })).status).toBe(400);
      const r = await ctx.t.c.req("POST", `/api/courses/${ctx.courseId}/assignments`, { json: body });
      expect(r.status).toBe(201);
      ctx.assignmentId = r.body.id;
      const past = await ctx.t.c.req("POST", `/api/courses/${ctx.courseId}/assignments`, {
        json: { name: "Closed", dueDate: inHours(-1), allowLate: false },
      });
      ctx.pastAssignmentId = past.body.id;
    });

    it("an enrolled student submits once, on time, with the file stored", async () => {
      const r = await submit(ctx.s1.c, ctx.assignmentId);
      expect(r.status).toBe(201);
      expect(r.body).toMatchObject({ isLate: false, score: null, studentId: ctx.s1.id });
      expect(r.body.attachment.storageKey).toMatch(
        new RegExp(`^assignments/${ctx.assignmentId}/submissions/${ctx.s1.id}/[0-9a-f-]{36}\\.bin$`),
      );
      ctx.submissionId = r.body.id;
      const again = await submit(ctx.s1.c, ctx.assignmentId);
      expect(again.status).toBe(409); // BR-09: remove first
      expect(again.body.data.code).toBe("ALREADY_SUBMITTED");
      const mine = await ctx.s1.c.req("GET", `/api/assignments/${ctx.assignmentId}/submissions/me`);
      expect(mine.body.id).toBe(ctx.submissionId);
    });

    it("rejects strangers, rejected applicants and teachers", async () => {
      expect((await submit(ctx.s2.c, ctx.assignmentId)).status).toBe(403);
      expect((await submit(ctx.t.c, ctx.assignmentId)).status).toBe(403);
      expect((await submit(new Client(), ctx.assignmentId)).status).toBe(401);
    });

    it("rejects an invalid submission file and keeps the existing submission (NFR-06)", async () => {
      const bad = await submit(ctx.s1.c, ctx.assignmentId, new Uint8Array([0x4d, 0x5a, 1, 2]), "hw.pdf");
      expect([409, 415]).toContain(bad.status);
      const mine = await ctx.s1.c.req("GET", `/api/assignments/${ctx.assignmentId}/submissions/me`);
      expect(mine.body.id).toBe(ctx.submissionId);
    });

    it("blocks submitting after the deadline when late work is off", async () => {
      const r = await submit(ctx.s1.c, ctx.pastAssignmentId);
      expect(r.status).toBe(403);
      expect(r.body.data.code).toBe("DEADLINE_PASSED");
    });

    it("accepts late work when enabled and marks it late (FR-05C)", async () => {
      await ctx.t.c.req("PATCH", `/api/courses/${ctx.courseId}/assignments/${ctx.pastAssignmentId}`, { json: { allowLate: true } });
      const r = await ctx.s1.c.upload("PUT", `/api/assignments/${ctx.pastAssignmentId}/submissions/me`,
        new TextEncoder().encode("Bài tập"), "work.txt", "text/plain");
      expect(r.status).toBe(201);
      expect(r.body.attachment).toMatchObject({ name: "work.txt", mimeType: "text/plain" });
      expect(r.body.isLate).toBe(true);
      // Moving the deadline later does not rewrite the flag.
      await ctx.t.c.req("PATCH", `/api/courses/${ctx.courseId}/assignments/${ctx.pastAssignmentId}`, { json: { dueDate: inHours(48) } });
      const mine = await ctx.s1.c.req("GET", `/api/assignments/${ctx.pastAssignmentId}/submissions/me`);
      expect(mine.body.isLate).toBe(true);
    });

    it("blocks removal after the deadline when late work is off (BR-07)", async () => {
      const mine = await ctx.s1.c.req("GET", `/api/assignments/${ctx.pastAssignmentId}/submissions/me`);
      await ctx.t.c.req("PATCH", `/api/courses/${ctx.courseId}/assignments/${ctx.pastAssignmentId}`, {
        json: { dueDate: inHours(-2), allowLate: false },
      });
      const r = await ctx.s1.c.req("DELETE", `/api/assignments/${ctx.pastAssignmentId}/submissions/${mine.body.id}`);
      expect(r.status).toBe(403);
    });

    it("only the course teacher lists and grades submissions (BR-08)", async () => {
      expect((await ctx.s1.c.req("GET", `/api/assignments/${ctx.assignmentId}/submissions`)).status).toBe(403);
      expect((await ctx.t2.c.req("GET", `/api/assignments/${ctx.assignmentId}/submissions`)).status).toBe(403);
      const list = await ctx.t.c.req("GET", `/api/assignments/${ctx.assignmentId}/submissions`);
      expect(list.body.submissions).toHaveLength(1);
      expect(list.body.assignment.id).toBe(ctx.assignmentId);

      const url = `/api/assignments/${ctx.assignmentId}/submissions/${ctx.submissionId}`;
      expect((await ctx.s1.c.req("PATCH", url, { json: { score: 100 } })).status).toBe(403);
      expect((await ctx.t2.c.req("PATCH", url, { json: { score: 100 } })).status).toBe(403);
      expect((await ctx.t.c.req("PATCH", url, { json: { score: -1 } })).status).toBe(400);
      const graded = await ctx.t.c.req("PATCH", url, { json: { score: 8.5, feedback: "Good" } });
      expect(graded.body).toMatchObject({ score: 8.5, feedback: "Good" });
      expect(graded.body.gradedAt).toEqual(expect.any(String));
      const revised = await ctx.t.c.req("PATCH", url, { json: { score: 9, feedback: null } });
      expect(revised.body.score).toBe(9);
    });

    it("the teacher can download a submission; another student cannot", async () => {
      const mine = await ctx.s1.c.req("GET", `/api/assignments/${ctx.assignmentId}/submissions/me`);
      const id = mine.body.attachment.id;
      expect((await ctx.t.c.req("GET", `/api/attachments/${id}`)).status).toBe(200);
      expect((await ctx.s1.c.req("GET", `/api/attachments/${id}`)).status).toBe(200);
      expect((await ctx.s2.c.req("GET", `/api/attachments/${id}`)).status).toBe(403);
      expect((await ctx.t2.c.req("GET", `/api/attachments/${id}`)).status).toBe(403);
    });

    it("a student sees only their own submissions", async () => {
      const list = await ctx.s1.c.req("GET", "/api/submissions");
      expect(list.body.every((s: { studentId: string }) => s.studentId === ctx.s1.id)).toBe(true);
      expect((await ctx.s2.c.req("GET", "/api/submissions")).body).toEqual([]);
    });

    it("withdrawing deletes the submission and its grade, and allows a new one", async () => {
      const del = await ctx.s2.c.req("DELETE", `/api/assignments/${ctx.assignmentId}/submissions/${ctx.submissionId}`);
      expect(del.status).toBe(403); // not enrolled / not theirs
      const ok = await ctx.s1.c.req("DELETE", `/api/assignments/${ctx.assignmentId}/submissions/${ctx.submissionId}`);
      expect(ok.status).toBe(204);
      expect((await ctx.s1.c.req("GET", `/api/assignments/${ctx.assignmentId}/submissions/me`)).body).toBeNull();
      const again = await submit(ctx.s1.c, ctx.assignmentId, pdf(1500));
      expect(again.status).toBe(201);
      expect(again.body.score).toBeNull();
    });

    it("two simultaneous submissions leave exactly one (BR-09 race)", async () => {
      const racer = await signUp("student", "racer");
      const joined = await racer.c.req("POST", "/api/enrollments", { json: { inviteCode: ctx.inviteCode } });
      expect(joined.status).toBe(201);
      await ctx.t.c.req("PATCH", `/api/courses/${ctx.courseId}/enrollments/${racer.id}`, { json: { status: "approved" } });
      const results = await Promise.all([
        submit(racer.c, ctx.assignmentId, pdf(3000, 0x31)),
        submit(racer.c, ctx.assignmentId, pdf(3000, 0x32)),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
      const list = await ctx.t.c.req("GET", `/api/assignments/${ctx.assignmentId}/submissions`);
      expect(list.body.submissions.filter((x: { studentId: string }) => x.studentId === racer.id)).toHaveLength(1);
    }, 30_000); // a bcrypt signup (about 0.5 s of CPU) plus four requests on a shared dev server

    it("tells the student they were graded", async () => {
      const n = await ctx.s1.c.req("GET", "/api/notifications");
      expect(n.body.map((x: { type: string }) => x.type)).toEqual(
        expect.arrayContaining(["enrollment_approved", "submission_graded"]),
      );
    });
  });

  describe("discussions and announcements (BR-08, FR-07)", () => {
    const base = () => `/api/courses/${ctx.courseId}/posts`;
    let postId: string;
    let replyId: string;

    it("members post and reply; outsiders cannot read or write", async () => {
      const p = await ctx.s1.c.req("POST", base(), { json: { body: "Question?" } });
      expect(p.status).toBe(201);
      postId = p.body.id;
      const r = await ctx.t.c.req("POST", base(), { json: { body: "Answer.", parentPostId: postId } });
      expect(r.status).toBe(201);
      replyId = r.body.id;
      expect((await ctx.s2.c.req("POST", base(), { json: { body: "hi" } })).status).toBe(403);
      expect((await ctx.s2.c.req("GET", base())).status).toBe(403);
      expect((await ctx.s1.c.req("GET", base())).body).toHaveLength(2);
    });

    it("a reply's parent must be in the same course", async () => {
      const other = await ctx.t2.c.req("POST", "/api/courses", { json: { name: "Other" } });
      const foreign = await ctx.t2.c.req("POST", `/api/courses/${other.body.id}/posts`, { json: { body: "x" } });
      const cross = await ctx.t.c.req("POST", base(), { json: { body: "x", parentPostId: foreign.body.id } });
      expect(cross.status).toBe(404);
    });

    it("only the teacher posts announcements, which notify enrolled students", async () => {
      expect((await ctx.s1.c.req("POST", base(), { json: { body: "Hear ye", isAnnouncement: true } })).status).toBe(403);
      expect((await ctx.t.c.req("POST", base(), { json: { body: "Re", isAnnouncement: true, parentPostId: postId } })).status).toBe(400);
      expect((await ctx.t.c.req("POST", base(), { json: { body: "Exam on Friday", isAnnouncement: true } })).status).toBe(201);
      const n = await ctx.s1.c.req("GET", "/api/notifications");
      expect(n.body.some((x: { type: string }) => x.type === "announcement")).toBe(true);
      expect((await ctx.s2.c.req("GET", "/api/notifications")).body.some((x: { type: string }) => x.type === "announcement")).toBe(false);
    });

    it("deletes a post only when it has no replies", async () => {
      expect((await ctx.s1.c.req("DELETE", `${base()}/${postId}`)).status).toBe(409);
      expect((await ctx.s1.c.req("DELETE", `${base()}/${replyId}`)).status).toBe(403); // not the author
      expect((await ctx.t.c.req("DELETE", `${base()}/${replyId}`)).status).toBe(204);
      expect((await ctx.s1.c.req("DELETE", `${base()}/${postId}`)).status).toBe(204);
    });

    it("dismisses only one's own notifications", async () => {
      const n = (await ctx.s1.c.req("GET", "/api/notifications")).body[0];
      expect((await ctx.s2.c.req("DELETE", `/api/notifications/${n.id}`)).status).toBe(404);
      expect((await ctx.s1.c.req("DELETE", `/api/notifications/${n.id}`)).status).toBe(204);
    });
  });

  describe("removal, deletion and session lifecycle", () => {
    it("removing a student revokes course access at once (BR-04)", async () => {
      expect((await ctx.t.c.req("DELETE", `/api/courses/${ctx.courseId}/enrollments/${ctx.s1.id}`)).status).toBe(204);
      expect((await ctx.s1.c.req("GET", `/api/courses/${ctx.courseId}`)).status).toBe(403);
      expect((await ctx.s1.c.req("GET", `/api/attachments/${ctx.fileId}`)).status).toBe(403);
    });

    it("refresh rotates the token; a replay within 30 s is a race, not theft", async () => {
      const c = new Client();
      await c.req("POST", "/api/auth/login", { json: { email: ctx.s1.email, password: "correct horse battery" } });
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
      await c.req("POST", "/api/auth/login", { json: { email: ctx.s1.email, password: "correct horse battery" } });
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
      await c.req("POST", "/api/auth/login", { json: { email: ctx.s1.email, password: "correct horse battery" } });
      const only = new Client();
      only.setCookie("vible_refresh", c.cookie("vible_refresh")!, "/api/auth");
      expect((await only.req("GET", "/api/auth/me")).status).toBe(401);
    });

    it("reusing a rotated token after 30 s revokes every session (reuse detection)", async () => {
      const victim = new Client();
      await victim.req("POST", "/api/auth/login", { json: { email: ctx.s2.email, password: "correct horse battery" } });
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
      const write = await old.req("POST", "/api/enrollments", { json: { inviteCode: ctx.inviteCode } });
      expect(write.status).toBe(401);
      expect(write.body.data.code).toBe("SESSION_REVOKED");
      expect(old.cookie("vible_session")).toBeUndefined();
      expect((await old.req("GET", "/api/auth/me")).status).toBe(401);
    }, 60_000);

    it("logout revokes the refresh token and clears the cookies", async () => {
      const c = new Client();
      await c.req("POST", "/api/auth/login", { json: { email: ctx.t.email, password: "correct horse battery" } });
      const token = c.cookie("vible_refresh")!;
      expect((await c.req("POST", "/api/auth/logout")).status).toBe(204);
      expect(c.cookie("vible_session")).toBeUndefined();
      expect(c.cookie("vible_refresh")).toBeUndefined();
      const again = new Client();
      again.setCookie("vible_refresh", token, "/api/auth");
      expect((await again.req("POST", "/api/auth/refresh")).status).toBe(401);
    });

    it("deleting a course removes it for everyone", async () => {
      expect((await ctx.t.c.req("DELETE", `/api/courses/${ctx.courseId}`)).status).toBe(204);
      expect((await ctx.t.c.req("GET", `/api/courses/${ctx.courseId}`)).status).toBe(404);
      expect((await ctx.t.c.req("GET", `/api/assignments/${ctx.assignmentId}/submissions`)).status).toBe(404);
    });
  });
});
