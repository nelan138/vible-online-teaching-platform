import {
  alias,
  and,
  courses,
  desc,
  enrollments,
  eq,
  notifications,
  sql,
  users,
  type Db,
} from "@vible/db";
import type { EnrollmentStatus, SessionUser } from "@vible/shared";
import { assertSessionCurrent, getCourseAccess, requireOwner } from "./access";
import { conflict, notFound } from "../utils/errors";

export interface EnrollmentDto {
  studentId: string;
  studentName: string;
  studentEmail: string;
  courseId: string;
  courseName: string;
  description: string;
  teacherId: string;
  teacherName: string;
  status: EnrollmentStatus;
  /** Set when the teacher approves; null otherwise. */
  enrolledAt: string | null;
}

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

function toDto(r: {
  studentId: string;
  studentName: string;
  studentEmail: string;
  courseId: string;
  courseName: string;
  description: string;
  teacherId: string;
  teacherName: string;
  status: EnrollmentStatus;
  decidedAt: Date | null;
}): EnrollmentDto {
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

async function getOne(db: Db, courseId: string, studentId: string): Promise<EnrollmentDto> {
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
): Promise<EnrollmentDto> {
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

export async function listStudentEnrollments(db: Db, user: SessionUser): Promise<EnrollmentDto[]> {
  const rows = await baseQuery(db)
    .where(eq(enrollments.studentId, user.id))
    .orderBy(desc(enrollments.requestedAt));
  return rows.map(toDto);
}

export async function listCourseEnrollments(
  db: Db,
  user: SessionUser,
  courseId: string,
): Promise<EnrollmentDto[]> {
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
): Promise<EnrollmentDto> {
  const course = requireOwner(await getCourseAccess(db, user, courseId, { checkVersion: true }));
  const [updated] = await db
    .update(enrollments)
    .set({ status, decidedAt: sql`now()` })
    .where(
      and(
        eq(enrollments.courseId, courseId),
        eq(enrollments.studentId, studentId),
        eq(enrollments.status, "pending"),
      ),
    )
    .returning({ studentId: enrollments.studentId });
  if (!updated) {
    await getOne(db, courseId, studentId); // 404 when there is no such request
    throw conflict("NOT_PENDING", "This request has already been decided.");
  }
  await db.insert(notifications).values({
    userId: studentId,
    courseId,
    type: status === "approved" ? "enrollment_approved" : "enrollment_rejected",
    body: `Your request to join "${course.title}" was ${status}.`,
  });
  return getOne(db, courseId, studentId);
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

