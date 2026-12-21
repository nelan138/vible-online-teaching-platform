import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { courses, users } from "../db/schema";
import type { SessionUser } from "#shared/auth";
import type { Course } from "#shared/types/course";
import type { CreateCourseInput, UpdateCourseInput } from "#shared/schemas";
import { assertSessionCurrent, getCourseAccess, requireMember, requireOwner } from "./access";
import { conflict, notFound, pgErrorCode, PG_UNIQUE_VIOLATION } from "../utils/errors";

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

function toDto(row: { inviteCode: string } & Omit<Course, "inviteCode">, showCode: boolean): Course {
  const { inviteCode, ...rest } = row;
  return showCode ? { ...rest, inviteCode } : rest;
}

/** FR-02A. Teacher only (the route checks the role). */
export async function createCourse(db: Db, user: SessionUser, input: CreateCourseInput): Promise<Course> {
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

export async function listTeacherCourses(db: Db, user: SessionUser): Promise<Course[]> {
  const rows = await db
    .select(courseColumns)
    .from(courses)
    .innerJoin(users, eq(users.id, courses.teacherId))
    .where(eq(courses.teacherId, user.id))
    .orderBy(desc(courses.createdAt));
  return rows.map((r) => toDto(r, true));
}

async function getCourseDto(db: Db, user: SessionUser, courseId: string): Promise<Course> {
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
export async function getCourse(db: Db, user: SessionUser, courseId: string): Promise<Course> {
  requireMember(await getCourseAccess(db, user, courseId, { checkVersion: false }));
  return getCourseDto(db, user, courseId);
}

export async function updateCourse(
  db: Db,
  user: SessionUser,
  courseId: string,
  input: UpdateCourseInput,
): Promise<Course> {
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
