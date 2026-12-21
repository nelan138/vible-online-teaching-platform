import { and, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { courses, enrollments, users, assignments } from "../db/schema";
import type { SessionUser } from "#shared/auth";
import { forbidden, notFound, sessionRevoked } from "../utils/errors";

export interface CourseAccess {
  course: { id: string; title: string; description: string; teacherId: string; inviteCode: string };
  /** `none` covers strangers and pending or rejected applicants (BR-04). */
  relation: "owner" | "student" | "none";
}

/**
 * Loads a course and the caller's relation to it in ONE query. With
 * `checkVersion` the same query also checks `users.token_version = :v`
 * (ADR-003 section 4.B), so a revoked session cannot mutate anything.
 * Reads pass `checkVersion: false`: they trust the token alone.
 */
export async function getCourseAccess(
  db: Db,
  user: SessionUser,
  courseId: string,
  opts: { checkVersion: boolean },
): Promise<CourseAccess> {
  const [row] = await db
    .select({
      id: courses.id,
      title: courses.title,
      description: courses.description,
      teacherId: courses.teacherId,
      inviteCode: courses.inviteCode,
      status: enrollments.status,
      tokenVersion: users.tokenVersion,
    })
    .from(courses)
    .innerJoin(users, eq(users.id, user.id))
    .leftJoin(
      enrollments,
      and(eq(enrollments.courseId, courses.id), eq(enrollments.studentId, user.id)),
    )
    .where(eq(courses.id, courseId))
    .limit(1);

  if (!row) {
    // No row: the course is missing, or the user no longer exists.
    if (opts.checkVersion) await assertSessionCurrent(db, user);
    throw notFound("Course");
  }
  if (opts.checkVersion && row.tokenVersion !== user.v) throw sessionRevoked();

  const course = {
    id: row.id,
    title: row.title,
    description: row.description,
    teacherId: row.teacherId,
    inviteCode: row.inviteCode,
  };
  if (row.teacherId === user.id) return { course, relation: "owner" };
  if (user.role === "student" && row.status === "approved") return { course, relation: "student" };
  return { course, relation: "none" };
}

/** The signed-in user owns the course (BR-02), or 403. */
export function requireOwner(access: CourseAccess): CourseAccess["course"] {
  if (access.relation !== "owner") throw forbidden("Only the course teacher can do this.");
  return access.course;
}

/** Owner or approved student (BR-04), or 403. */
export function requireMember(access: CourseAccess): CourseAccess["course"] {
  if (access.relation === "none") throw forbidden("You are not a member of this course.");
  return access.course;
}

/** For mutations that do not touch a course: 401 when the session was revoked. */
export async function assertSessionCurrent(db: Db, user: SessionUser): Promise<void> {
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, user.id), eq(users.tokenVersion, user.v)))
    .limit(1);
  if (!row) throw sessionRevoked();
}

export async function getAssignmentRow(db: Db, assignmentId: string) {
  const [row] = await db.select().from(assignments).where(eq(assignments.id, assignmentId)).limit(1);
  if (!row) throw notFound("Assignment");
  return row;
}
