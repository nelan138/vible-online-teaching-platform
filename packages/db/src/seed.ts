import "dotenv/config";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as s from "./schema/index.js";

// Dev-only: wipes every table, then inserts sample data. The password hash is a
// throwaway placeholder until password.ts exists (Phase 4).
const PLACEHOLDER_HASH = "seed-placeholder-not-a-real-hash";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const pool = new pg.Pool({ connectionString: url });
  const db = drizzle(pool, { schema: s });

  await db.execute(sql`
    TRUNCATE users, refresh_tokens, courses, enrollments, attachments,
      contents, content_attachments, assignments, assignment_attachments,
      submissions, discussion_posts, notifications CASCADE`);

  const [t1, t2] = await db
    .insert(s.users)
    .values([
      { email: "teacher1@vible.test", name: "Tran Teacher", role: "teacher", passwordHash: PLACEHOLDER_HASH },
      { email: "teacher2@vible.test", name: "Le Teacher", role: "teacher", passwordHash: PLACEHOLDER_HASH },
    ])
    .returning();
  const [s1, s2, s3] = await db
    .insert(s.users)
    .values([
      { email: "student1@vible.test", name: "Nguyen Student", role: "student", passwordHash: PLACEHOLDER_HASH },
      { email: "student2@vible.test", name: "Pham Student", role: "student", passwordHash: PLACEHOLDER_HASH },
      { email: "student3@vible.test", name: "Vo Student", role: "student", passwordHash: PLACEHOLDER_HASH },
    ])
    .returning();

  const [c1, c2] = await db
    .insert(s.courses)
    .values([
      { teacherId: t1!.id, title: "Intro to Software Engineering", description: "CSC13002", inviteCode: "SE-2026" },
      { teacherId: t2!.id, title: "Databases", description: "Relational design", inviteCode: "DB-2026" },
    ])
    .returning();

  await db.insert(s.enrollments).values([
    { courseId: c1!.id, studentId: s1!.id, status: "approved", decidedAt: new Date() },
    { courseId: c1!.id, studentId: s2!.id, status: "pending" },
    { courseId: c1!.id, studentId: s3!.id, status: "rejected", decidedAt: new Date() },
    { courseId: c2!.id, studentId: s1!.id, status: "approved", decidedAt: new Date() },
  ]);

  const [slides, brief, work] = await db
    .insert(s.attachments)
    .values([
      { uploaderId: t1!.id, storageKey: crypto.randomUUID(), fileName: "week1.pdf", mimeType: "application/pdf", sizeBytes: 120_000 },
      { uploaderId: t1!.id, storageKey: crypto.randomUUID(), fileName: "assignment1.pdf", mimeType: "application/pdf", sizeBytes: 80_000 },
      { uploaderId: s1!.id, storageKey: crypto.randomUUID(), fileName: "solution.zip", mimeType: "application/zip", sizeBytes: 2_000_000 },
    ])
    .returning();

  const [material] = await db
    .insert(s.contents)
    .values({ courseId: c1!.id, title: "Week 1 slides", body: "Welcome to the course." })
    .returning();
  await db.insert(s.contentAttachments).values({ contentId: material!.id, attachmentId: slides!.id });

  const [assignment] = await db
    .insert(s.assignments)
    .values({
      courseId: c1!.id,
      title: "Assignment 1",
      description: "Write a vision document.",
      dueAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
      allowLate: false,
    })
    .returning();
  await db.insert(s.assignmentAttachments).values({ assignmentId: assignment!.id, attachmentId: brief!.id });

  await db
    .insert(s.submissions)
    .values({
      assignmentId: assignment!.id,
      studentId: s1!.id,
      attachmentId: work!.id,
      isLate: false,
      score: "9.00",
      feedback: "Well structured.",
      gradedAt: new Date(),
    });

  const [announcement] = await db
    .insert(s.discussionPosts)
    .values({ courseId: c1!.id, authorId: t1!.id, body: "Assignment 1 is out.", isAnnouncement: true })
    .returning();
  await db
    .insert(s.discussionPosts)
    .values({ courseId: c1!.id, authorId: s1!.id, parentId: announcement!.id, body: "Thanks!" });

  await db.insert(s.notifications).values({
    userId: s1!.id,
    courseId: c1!.id,
    type: "enrollment_approved",
    body: "You were approved for Intro to Software Engineering.",
  });

  await pool.end();
  console.log("seed ok");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
