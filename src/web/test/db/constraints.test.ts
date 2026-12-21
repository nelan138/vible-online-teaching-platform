import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import * as s from "../../server/db/schema";
import {
  CHECK_VIOLATION,
  UNIQUE_VIOLATION,
  db,
  hash,
  pgCode,
  pool,
  truncateAll,
} from "./helpers";

beforeEach(truncateAll);
afterAll(() => pool.end());

async function user(email: string, role: "student" | "teacher" = "student") {
  const [u] = await db
    .insert(s.users)
    .values({ email, name: email, role, passwordHash: hash })
    .returning();
  return u!;
}

async function course(teacherId: string, inviteCode = "CODE-1") {
  const [c] = await db
    .insert(s.courses)
    .values({ teacherId, title: "Course", inviteCode })
    .returning();
  return c!;
}

async function attachment(uploaderId: string, sizeBytes = 1000) {
  const [a] = await db
    .insert(s.attachments)
    .values({
      uploaderId,
      storageKey: crypto.randomUUID(),
      fileName: "f.pdf",
      mimeType: "application/pdf",
      sizeBytes,
    })
    .returning();
  return a!;
}

async function assignment(courseId: string) {
  const [a] = await db
    .insert(s.assignments)
    .values({ courseId, title: "A1", dueAt: new Date() })
    .returning();
  return a!;
}

describe("unique constraints", () => {
  it("rejects a duplicate email", async () => {
    await user("a@x.test");
    expect(await pgCode(user("a@x.test"))).toBe(UNIQUE_VIOLATION);
  });

  it("rejects an email that differs only by case (BR-01)", async () => {
    await user("a@x.test");
    expect(await pgCode(user("A@X.test"))).toBe(UNIQUE_VIOLATION);
  });

  it("rejects a duplicate invite code", async () => {
    const t = await user("t@x.test", "teacher");
    await course(t.id, "SAME");
    expect(await pgCode(course(t.id, "SAME"))).toBe(UNIQUE_VIOLATION);
  });

  it("rejects a duplicate storage key", async () => {
    const u = await user("u@x.test");
    const a = await attachment(u.id);
    const code = await pgCode(
      db.insert(s.attachments).values({
        uploaderId: u.id,
        storageKey: a.storageKey,
        fileName: "g.pdf",
        mimeType: "application/pdf",
        sizeBytes: 10,
      }),
    );
    expect(code).toBe(UNIQUE_VIOLATION);
  });

  it("rejects a duplicate refresh token hash", async () => {
    const u = await user("u@x.test");
    const row = { userId: u.id, tokenHash: "h", expiresAt: new Date() };
    await db.insert(s.refreshTokens).values(row);
    expect(await pgCode(db.insert(s.refreshTokens).values(row))).toBe(UNIQUE_VIOLATION);
  });

  it("rejects a second enrollment row for the same student and course", async () => {
    const t = await user("t@x.test", "teacher");
    const st = await user("s@x.test");
    const c = await course(t.id);
    await db.insert(s.enrollments).values({ courseId: c.id, studentId: st.id });
    expect(
      await pgCode(db.insert(s.enrollments).values({ courseId: c.id, studentId: st.id })),
    ).toBe(UNIQUE_VIOLATION);
  });

  it("rejects a second submission per student per assignment (BR-09)", async () => {
    const t = await user("t@x.test", "teacher");
    const st = await user("s@x.test");
    const c = await course(t.id);
    const a = await assignment(c.id);
    const f1 = await attachment(st.id);
    const f2 = await attachment(st.id);
    await db.insert(s.submissions).values({ assignmentId: a.id, studentId: st.id, attachmentId: f1.id });
    const code = await pgCode(
      db.insert(s.submissions).values({ assignmentId: a.id, studentId: st.id, attachmentId: f2.id }),
    );
    expect(code).toBe(UNIQUE_VIOLATION);
  });
});

describe("attachments.size_bytes check", () => {
  it.each([0, -1, 20_971_521])("rejects %i bytes", async (size) => {
    const u = await user("u@x.test");
    expect(await pgCode(attachment(u.id, size))).toBe(CHECK_VIOLATION);
  });

  it.each([1, 20_971_520])("accepts %i bytes", async (size) => {
    const u = await user("u@x.test");
    expect((await attachment(u.id, size)).sizeBytes).toBe(size);
  });
});

describe("submission grading", () => {
  async function submission(score?: string) {
    const t = await user("t@x.test", "teacher");
    const st = await user("s@x.test");
    const a = await assignment((await course(t.id)).id);
    const f = await attachment(st.id);
    return db
      .insert(s.submissions)
      .values({ assignmentId: a.id, studentId: st.id, attachmentId: f.id, score })
      .returning();
  }

  it("rejects a negative score", async () => {
    expect(await pgCode(submission("-0.01"))).toBe(CHECK_VIOLATION);
  });

  it("accepts a zero score, and an ungraded submission with null score", async () => {
    expect((await submission("0"))[0]!.score).toBe("0.00");
    await truncateAll();
    const [row] = await submission();
    expect(row!.score).toBeNull();
    expect(row!.isLate).toBe(false);
  });
});

describe("discussion posts", () => {
  it("rejects an announcement that is a reply", async () => {
    const t = await user("t@x.test", "teacher");
    const c = await course(t.id);
    const [p] = await db
      .insert(s.discussionPosts)
      .values({ courseId: c.id, authorId: t.id, body: "top" })
      .returning();
    const code = await pgCode(
      db.insert(s.discussionPosts).values({
        courseId: c.id,
        authorId: t.id,
        parentId: p!.id,
        body: "reply",
        isAnnouncement: true,
      }),
    );
    expect(code).toBe(CHECK_VIOLATION);
  });
});

describe("cascade deletes", () => {
  it("deleting a course removes its enrollments, contents, assignments, submissions and posts", async () => {
    const t = await user("t@x.test", "teacher");
    const st = await user("s@x.test");
    const c = await course(t.id);
    const a = await assignment(c.id);
    const f = await attachment(st.id);

    await db.insert(s.enrollments).values({ courseId: c.id, studentId: st.id, status: "approved" });
    await db.insert(s.contents).values({ courseId: c.id, title: "M" });
    await db.insert(s.submissions).values({ assignmentId: a.id, studentId: st.id, attachmentId: f.id });
    const [post] = await db
      .insert(s.discussionPosts)
      .values({ courseId: c.id, authorId: t.id, body: "hi" })
      .returning();
    await db
      .insert(s.discussionPosts)
      .values({ courseId: c.id, authorId: st.id, parentId: post!.id, body: "reply" });

    await db.delete(s.courses).where(eq(s.courses.id, c.id));

    for (const table of [s.enrollments, s.contents, s.assignments, s.submissions, s.discussionPosts]) {
      expect(await db.select().from(table)).toHaveLength(0);
    }
    // The user and the attachment row are untouched. The reconciler removes
    // unreferenced attachments (and their R2 objects) after 24 hours.
    expect(await db.select().from(s.users)).toHaveLength(2);
    expect(await db.select().from(s.attachments)).toHaveLength(1);
  });

  it("deleting an assignment removes its submissions and join rows", async () => {
    const t = await user("t@x.test", "teacher");
    const st = await user("s@x.test");
    const c = await course(t.id);
    const a = await assignment(c.id);
    const f = await attachment(t.id);
    const g = await attachment(st.id);
    await db.insert(s.assignmentAttachments).values({ assignmentId: a.id, attachmentId: f.id });
    await db.insert(s.submissions).values({ assignmentId: a.id, studentId: st.id, attachmentId: g.id });

    await db.delete(s.assignments).where(eq(s.assignments.id, a.id));

    expect(await db.select().from(s.submissions)).toHaveLength(0);
    expect(await db.select().from(s.assignmentAttachments)).toHaveLength(0);
  });

  it("deleting content removes its attachment links", async () => {
    const t = await user("t@x.test", "teacher");
    const c = await course(t.id);
    const f = await attachment(t.id);
    const [m] = await db.insert(s.contents).values({ courseId: c.id, title: "M" }).returning();
    await db.insert(s.contentAttachments).values({ contentId: m!.id, attachmentId: f.id });

    await db.delete(s.contents).where(eq(s.contents.id, m!.id));

    expect(await db.select().from(s.contentAttachments)).toHaveLength(0);
    expect(await db.select().from(s.attachments)).toHaveLength(1);
  });

  it("deleting a user removes their refresh tokens", async () => {
    const u = await user("u@x.test");
    await db.insert(s.refreshTokens).values({ userId: u.id, tokenHash: "h", expiresAt: new Date() });
    await db.delete(s.users).where(eq(s.users.id, u.id));
    expect(await db.select().from(s.refreshTokens)).toHaveLength(0);
  });
});
