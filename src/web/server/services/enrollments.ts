import { and, desc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "../db/client";
import { courses, enrollments, users } from "../db/schema";
import type { SessionUser } from "#shared/auth";
import type { CourseParticipant, Enrollment } from "#shared/types/enrollment";
import { assertSessionCurrent, getCourseAccess, requireMember, requireOwner } from "./access";
import { conflict, notFound } from "../utils/errors";

const student = alias(users, "student");
const teacher = alias(users, "teacher");

const enrollmentColumns = {
  studentId: enrollments.studentId,
  studentName: student.name,
  studentEmail: student.email,
  courseId: enrollments.courseId,
  courseName: courses.title,
  description: courses.description,
  teacherId: courses.teacherId,
  teacherName: teacher.name,
  status: enrollments.status,
  decidedAt: enrollments.decidedAt,
};

function toDto(r: Omit<Enrollment, "enrolledAt"> & { decidedAt: Date | null }): Enrollment {
  const { decidedAt, ...rest } = r;
  return { ...rest, enrolledAt: r.status === "approved" && decidedAt ? decidedAt.toISOString() : null };
}

function baseQuery(db: Db) {
  return db
    .select(enrollmentColumns)
    .from(enrollments)
    .innerJoin(courses, eq(courses.id, enrollments.courseId))
    .innerJoin(student, eq(student.id, enrollments.studentId))
    .innerJoin(teacher, eq(teacher.id, courses.teacherId));
}

async function getOne(db: Db, courseId: string, studentId: string): Promise<Enrollment> {
  const [row] = await baseQuery(db)
    .where(and(eq(enrollments.courseId, courseId), eq(enrollments.studentId, studentId)))
    .limit(1);
  if (!row) throw notFound("Enrollment");
  return toDto(row);
}

/** FR-03C / BR-03. A rejected student may ask again; pending and approved are duplicates. */
export async function requestEnrollment(
  db: Db,
  user: SessionUser,
  inviteCode: string,
): Promise<Enrollment> {
  await assertSessionCurrent(db, user);
  const [course] = await db
    .select({ id: courses.id })
    .from(courses)
    .where(eq(courses.inviteCode, inviteCode.toUpperCase()))
    .limit(1);
  if (!course) throw notFound("Course for this invite code");

  // One statement: insert, or reopen a rejected request. Pending and
  // approved rows are left alone, so a duplicate returns no row.
  const [written] = await db
    .insert(enrollments)
    .values({ courseId: course.id, studentId: user.id })
    .onConflictDoUpdate({
      target: [enrollments.courseId, enrollments.studentId],
      set: { status: "pending", requestedAt: sql`now()`, decidedAt: null },
      setWhere: eq(enrollments.status, "rejected"),
    })
    .returning({ courseId: enrollments.courseId });
  if (!written) {
    throw conflict("ALREADY_REQUESTED", "You already requested or joined this course.");
  }
  return getOne(db, course.id, user.id);
}

export async function listStudentEnrollments(db: Db, user: SessionUser): Promise<Enrollment[]> {
  const rows = await baseQuery(db)
    .where(eq(enrollments.studentId, user.id))
    .orderBy(desc(enrollments.requestedAt));
  return rows.map(toDto);
}

export async function listCourseParticipants(
  db: Db,
  user: SessionUser,
  courseId: string,
): Promise<CourseParticipant[]> {
  requireMember(await getCourseAccess(db, user, courseId, { checkVersion: false }));
  return db
    .select({ studentId: enrollments.studentId, studentName: student.name })
    .from(enrollments)
    .innerJoin(student, eq(student.id, enrollments.studentId))
    .where(and(eq(enrollments.courseId, courseId), eq(enrollments.status, "approved")))
    .orderBy(student.name, enrollments.studentId);
}

export async function listCourseEnrollments(
  db: Db,
  user: SessionUser,
  courseId: string,
): Promise<Enrollment[]> {
  requireOwner(await getCourseAccess(db, user, courseId, { checkVersion: false }));
  const rows = await baseQuery(db)
    .where(eq(enrollments.courseId, courseId))
    .orderBy(desc(enrollments.requestedAt));
  return rows.map(toDto);
}

/** FR-03A. Only a pending request can be decided. */
export async function reviewEnrollment(
  db: Db,
  user: SessionUser,
  courseId: string,
  studentId: string,
  status: "approved" | "rejected",
): Promise<Enrollment> {
  const course = requireOwner(await getCourseAccess(db, user, courseId, { checkVersion: true }));
  // The notification is driven by RETURNING, so only the winning decision sends one.
  const [notice, [row]] = await db.batch([
    db.execute(sql`
      WITH decided AS (
        UPDATE enrollments SET status = ${status}, decided_at = now()
        WHERE course_id = ${courseId} AND student_id = ${studentId} AND status = 'pending'
        RETURNING student_id, course_id
      )
      INSERT INTO notifications (user_id, course_id, type, body)
      SELECT student_id, course_id,
        ${status === "approved" ? "enrollment_approved" : "enrollment_rejected"},
        ${`Your request to join "${course.title}" was ${status}.`}
      FROM decided RETURNING user_id`),
    baseQuery(db).where(and(eq(enrollments.courseId, courseId), eq(enrollments.studentId, studentId))).limit(1),
  ]);
  if (!row) throw notFound("Enrollment");
  if (!notice.rows.length) throw conflict("NOT_PENDING", "This request has already been decided.");
  return toDto(row);
}

/** FR-03B / BR-04: removal revokes access immediately (access is read from this table). */
export async function removeEnrollment(
  db: Db,
  user: SessionUser,
  courseId: string,
  studentId: string,
): Promise<void> {
  requireOwner(await getCourseAccess(db, user, courseId, { checkVersion: true }));
  const removed = await db
    .delete(enrollments)
    .where(and(eq(enrollments.courseId, courseId), eq(enrollments.studentId, studentId)))
    .returning({ studentId: enrollments.studentId });
  if (removed.length === 0) throw notFound("Enrollment");
}

