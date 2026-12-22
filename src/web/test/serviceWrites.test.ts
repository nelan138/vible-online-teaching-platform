import { afterEach, describe, expect, it, vi } from "vitest";
import { neonConfig } from "@neondatabase/serverless";
import { createDb } from "../server/db/client";
import { hashRefreshToken, refreshSession, register } from "../server/services/auth";
import { verifyAccessToken } from "../server/utils/jwt";
import { getCourse } from "../server/services/courses";
import { listCourseParticipants, reviewEnrollment } from "../server/services/enrollments";
import { gradeSubmission, recordSubmission } from "../server/services/submissions";
import { createPost } from "../server/services/discussions";

const db = createDb("postgres://test:test@db.example.invalid/test");
const teacher = { id: "teacher", role: "teacher", v: 1 } as const;
const access = [["course", "Course", "", teacher.id, "CODE", null, 1]];
const now = "2026-01-01T10:00:00.000Z";
const originalFetch = neonConfig.fetchFunction;

afterEach(() => {
  neonConfig.fetchFunction = originalFetch;
  vi.restoreAllMocks();
});

type Query = { query: string; params: unknown[] };

// Exercise Drizzle's SQL generation, Neon transaction boundaries and DTO mapping in memory.
function simulate(...responses: unknown[][][]) {
  const calls: Query[][] = [];
  neonConfig.fetchFunction = async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as Query & { queries?: Query[] };
    const queries = body.queries ?? [body];
    calls.push(queries);
    const results = queries.map(() => {
      const rows = responses.shift();
      if (!rows) throw new Error("Unexpected database query");
      const fields = (rows[0] ?? []).map((value, i) => ({
        name: String(i),
        dataTypeID: typeof value === "boolean" ? 16 : typeof value === "number" ? 23 : 25,
      }));
      const wireRows = rows.map(row => row.map(value => {
        if (typeof value === "boolean") return value ? "t" : "f";
        return value === null ? null : String(value);
      }));
      return { rows: wireRows, fields, rowCount: rows.length };
    });
    return Response.json(body.queries ? { results } : results[0]);
  };
  return calls;
}

describe("course member access", () => {
  const student = { id: "student", role: "student", v: 1 } as const;
  const member = [["course", "Course", "", teacher.id, "CODE", "approved", 1]];

  it("returns the invite code and a names-only student roster to approved members", async () => {
    simulate(member, [["course", "Course", "", "CODE", teacher.id, "Teacher"]]);
    expect((await getCourse(db, student, "course")).inviteCode).toBe("CODE");
    const calls = simulate(member, [["peer", "Classmate"]]);
    expect(await listCourseParticipants(db, student, "course")).toEqual([{ studentId: "peer", studentName: "Classmate" }]);
    expect(calls[1]![0]!.params).toEqual(["course", "approved"]);
    expect(calls[1]![0]!.query).not.toContain("email");
  });

  it.each([null, "pending", "rejected"])("blocks nonmembers with enrollment status %s", async (status) => {
    const denied = [["course", "Course", "", teacher.id, "CODE", status, 1]];
    simulate(denied, denied);
    await expect(getCourse(db, student, "course")).rejects.toMatchObject({ statusCode: 403 });
    await expect(listCourseParticipants(db, student, "course")).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe("notification writes", () => {
  const enrollment = [["student", "S", "s@example.com", "course", "Course", "", teacher.id, "T", "approved", now]];

  it("sends a notice only for a pending decision and returns the same transaction's enrollment", async () => {
    const calls = simulate(access, [["student"]], enrollment);
    const result = await reviewEnrollment(db, teacher, "course", "student", "approved");
    expect(result).toMatchObject({ status: "approved", enrolledAt: now });
    expect(calls).toHaveLength(2);
    expect(calls[1]).toHaveLength(2);
    expect(calls[1]![0]!.query).toMatch(/UPDATE enrollments.*status = 'pending'.*INSERT INTO notifications.*FROM decided/s);
    expect(calls[1]![0]!.params).toContain("enrollment_approved");
  });

  it("preserves the distinction between missing and already decided requests", async () => {
    simulate(access, [], enrollment);
    await expect(reviewEnrollment(db, teacher, "course", "student", "rejected")).rejects.toMatchObject({ statusCode: 409 });
    simulate(access, [], []);
    await expect(reviewEnrollment(db, teacher, "course", "student", "rejected")).rejects.toMatchObject({ statusCode: 404 });
  });

  it("does not notify when a submission is missing or belongs to a different assignment", async () => {
    const calls = simulate([["a", "course", "Homework", "", now, false, now]], access, [], []);
    await expect(gradeSubmission(db, teacher, "a", "s", { score: 0, feedback: null })).rejects.toMatchObject({ statusCode: 404 });
    expect(calls[2]![0]!.query).toMatch(/UPDATE submissions.*AND assignment_id.*INSERT INTO notifications.*FROM graded/s);
    expect(calls[2]![0]!.params).toContain("a");
  });

  it.each([true, false])("batches a post with notices only for announcements (%s)", async (isAnnouncement) => {
    const calls = simulate(access, [], [["post", "course", teacher.id, "T", null, "Hello", isAnnouncement, now]], []);
    const result = await createPost(db, teacher, "course", { body: "Hello", isAnnouncement, parentPostId: null });
    expect(result).toMatchObject({ postedAt: now, isAnnouncement });
    expect(calls).toHaveLength(2);
    expect(calls[1]).toHaveLength(isAnnouncement ? 3 : 2);
    if (isAnnouncement) expect(calls[1]![2]!.query).toMatch(/INSERT INTO notifications.*status = 'approved'/s);
  });
});

describe("submission uploads", () => {
  const student = { id: "student", role: "student", v: 1 } as const;
  const file = { id: "file", storageKey: "key", fileName: "a.pdf", mimeType: "application/pdf", sizeBytes: 8 };
  const assignment = [["a", "course", "Homework", "", now, false, now]];
  const enrolled = [["course", "Course", "", teacher.id, "CODE", "approved", 1]];

  it("uses the current membership and deadline when the file finishes uploading", async () => {
    const removed = simulate(assignment, access);
    await expect(recordSubmission(db, student, "a", file, new Date(now))).rejects.toMatchObject({ statusCode: 403 });
    expect(removed).toHaveLength(2);
    const closed = simulate(assignment, enrolled);
    await expect(recordSubmission(db, student, "a", file, new Date(Date.parse(now) + 1))).rejects.toMatchObject({
      data: { code: "DEADLINE_PASSED" },
    });
    expect(closed).toHaveLength(2);
  });

  it("returns the saved submission from the same batch as the two inserts", async () => {
    const calls = simulate(assignment, enrolled, [], [], [[
      "s", "a", student.id, "S", now, false, null, null, null,
      file.id, student.id, file.storageKey, file.fileName, file.mimeType, file.sizeBytes, now,
    ]]);
    const result = await recordSubmission(db, student, "a", file, new Date(now));
    expect(calls).toHaveLength(3);
    expect(calls[2]).toHaveLength(3);
    expect(result).toMatchObject({ isLate: false, submittedAt: now, attachment: { id: file.id, name: file.fileName } });
  });
});

describe("session writes", () => {
  const secret = btoa("local unit test key for sessions");

  it("creates the user and the first session in one transaction", async () => {
    const calls = simulate([], []);
    const result = await register(db, { email: "s@example.com", password: "test-pass-123", role: "student" }, secret);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toHaveLength(2);
    expect(calls[0]![0]!.params).toContain(result.user.id);
    expect(calls[0]![1]!.params).toContain(result.user.id);
    expect(calls[0]![1]!.params).toContain(await hashRefreshToken(result.refreshToken));
    expect(await verifyAccessToken(result.accessToken, { current: secret })).toMatchObject({ sub: result.user.id, v: 1 });
  });

  it("saves a replacement only if the previous token was rotated in the same statement", async () => {
    const calls = simulate([["s", "Student", "s@example.com", "student", 4]]);
    const result = await refreshSession(db, "previous", secret);
    if (!result.ok) throw new Error("Unexpected refresh failure");
    expect(calls).toHaveLength(1);
    const statement = calls[0]![0]!;
    expect(statement.query).toMatch(/UPDATE refresh_tokens.*revoked_at IS NULL.*INSERT INTO refresh_tokens.*FROM rotated/s);
    expect(statement.query).toContain('inner join "replacement" on "users"."id" = "replacement"."user_id"');
    expect(statement.params).toContain(await hashRefreshToken("previous"));
    expect(statement.params).toContain(await hashRefreshToken(result.refreshToken));
    expect(await verifyAccessToken(result.accessToken, { current: secret })).toMatchObject({ sub: "s", v: 4 });
  });

  it("preserves the losing tab's refresh race result", async () => {
    const calls = simulate([], [["s", false, 1]]);
    expect(await refreshSession(db, "previous", secret)).toEqual({ ok: false, reason: "race" });
    expect(calls).toHaveLength(2);
  });
});
