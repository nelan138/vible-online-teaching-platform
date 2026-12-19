import { and, courses, desc, eq, users, type Db } from "@vible/db";
import type { CreateCourseInput, SessionUser, UpdateCourseInput } from "@vible/shared";
import { assertSessionCurrent, getCourseAccess, requireMember, requireOwner } from "./access";
import { conflict, notFound, pgErrorCode, PG_UNIQUE_VIOLATION } from "../utils/errors";

export interface CourseDto {
  id: string;
  name: string;
  description: string;
  /** Only the owner sees it. */
  inviteCode?: string;
  teacherId: string;
  teacherName: string;
}

// Unambiguous characters only (no 0/O, 1/I/L), so codes are easy to read out.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;

export function generateInviteCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  // 256 is not a multiple of 31, but the bias is below 0.4% and the code is
  // not a secret; uniqueness is enforced by the database.
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

const courseColumns = {
  id: courses.id,
  name: courses.title,
  description: courses.description,
  inviteCode: courses.inviteCode,
  teacherId: courses.teacherId,
  teacherName: users.name,
};

function toDto(row: { inviteCode: string } & Omit<CourseDto, "inviteCode">, showCode: boolean): CourseDto {
  const { inviteCode, ...rest } = row;
  return showCode ? { ...rest, inviteCode } : rest;
}

/** FR-02A. Teacher only (the route checks the role). */
export async function createCourse(db: Db, user: SessionUser, input: CreateCourseInput): Promise<CourseDto> {
  await assertSessionCurrent(db, user);
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const [row] = await db
        .insert(courses)
        .values({
          teacherId: user.id,
          title: input.name,
          description: input.description,
          inviteCode: generateInviteCode(),
        })
        .returning({ id: courses.id });
      return getCourseDto(db, user, row!.id);
    } catch (e) {
      if (pgErrorCode(e) !== PG_UNIQUE_VIOLATION) throw e;
    }
  }
  throw conflict("INVITE_CODE_COLLISION", "Could not generate an invite code. Try again.");
}

export async function listTeacherCourses(db: Db, user: SessionUser): Promise<CourseDto[]> {
  const rows = await db
    .select(courseColumns)
    .from(courses)
    .innerJoin(users, eq(users.id, courses.teacherId))
    .where(eq(courses.teacherId, user.id))
    .orderBy(desc(courses.createdAt));
  return rows.map((r) => toDto(r, true));
}

async function getCourseDto(db: Db, user: SessionUser, courseId: string): Promise<CourseDto> {
  const [row] = await db
    .select(courseColumns)
    .from(courses)
    .innerJoin(users, eq(users.id, courses.teacherId))
    .where(eq(courses.id, courseId))
    .limit(1);
  if (!row) throw notFound("Course");
  return toDto(row, row.teacherId === user.id);
}

/** BR-04: owner and approved students only. */
export async function getCourse(db: Db, user: SessionUser, courseId: string): Promise<CourseDto> {
  requireMember(await getCourseAccess(db, user, courseId, { checkVersion: false }));
  return getCourseDto(db, user, courseId);
}

export async function updateCourse(
  db: Db,
  user: SessionUser,
  courseId: string,
  input: UpdateCourseInput,
): Promise<CourseDto> {
  requireOwner(await getCourseAccess(db, user, courseId, { checkVersion: true }));
  await db
    .update(courses)
    .set({
      ...(input.name !== undefined && { title: input.name }),
      ...(input.description !== undefined && { description: input.description }),
    })
    .where(and(eq(courses.id, courseId), eq(courses.teacherId, user.id)));
  return getCourseDto(db, user, courseId);
}

/**
 * FR-02B. Enrollments, content, assignments, submissions and posts go with
 * the course (ON DELETE CASCADE). Their R2 objects become orphans that the
 * nightly reconciler removes.
 */
export async function deleteCourse(db: Db, user: SessionUser, courseId: string): Promise<void> {
  requireOwner(await getCourseAccess(db, user, courseId, { checkVersion: true }));
  await db.delete(courses).where(and(eq(courses.id, courseId), eq(courses.teacherId, user.id)));
}
