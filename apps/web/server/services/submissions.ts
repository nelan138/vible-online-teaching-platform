import {
  and,
  asc,
  attachments,
  desc,
  eq,
  notifications,
  sql,
  submissions,
  users,
  type Db,
} from "@vible/db";
import type { GradeSubmissionInput, SessionUser } from "@vible/shared";
import { getAssignmentRow, getCourseAccess, requireOwner } from "./access";
import { toFileDto, type FileDto } from "./attachments";
import { assignmentDto, type AssignmentDto } from "./content";
import { filesByAssignment } from "./attachments";
import { apiError, conflict, forbidden, notFound, pgErrorCode, PG_UNIQUE_VIOLATION } from "../utils/errors";

export interface SubmissionDto {
  id: string;
  assignmentId: string;
  studentId: string;
  studentName: string;
  attachment: FileDto;
  submittedAt: string;
  /** FR-05C: fixed when the student submitted. */
  isLate: boolean;
  score: number | null;
  feedback: string | null;
  gradedAt: string | null;
}

const submissionColumns = {
  id: submissions.id,
  assignmentId: submissions.assignmentId,
  studentId: submissions.studentId,
  studentName: users.name,
  submittedAt: submissions.submittedAt,
  isLate: submissions.isLate,
  score: submissions.score,
  feedback: submissions.feedback,
  gradedAt: submissions.gradedAt,
  file: attachments,
};

type Row = {
  id: string;
  assignmentId: string;
  studentId: string;
  studentName: string;
  submittedAt: Date;
  isLate: boolean;
  score: string | null;
  feedback: string | null;
  gradedAt: Date | null;
  file: typeof attachments.$inferSelect;
};

function toDto(r: Row): SubmissionDto {
  return {
    id: r.id,
    assignmentId: r.assignmentId,
    studentId: r.studentId,
    studentName: r.studentName,
    attachment: toFileDto(r.file),
    submittedAt: r.submittedAt.toISOString(),
    isLate: r.isLate,
    score: r.score === null ? null : Number(r.score),
    feedback: r.feedback,
    gradedAt: r.gradedAt?.toISOString() ?? null,
  };
}

function baseQuery(db: Db) {
  return db
    .select(submissionColumns)
    .from(submissions)
    .innerJoin(users, eq(users.id, submissions.studentId))
    .innerJoin(attachments, eq(attachments.id, submissions.attachmentId));
}

async function getById(db: Db, submissionId: string): Promise<SubmissionDto> {
  const [row] = await baseQuery(db).where(eq(submissions.id, submissionId)).limit(1);
  if (!row) throw notFound("Submission");
  return toDto(row);
}

/** FR-05B: the signed-in student's submission for one assignment, or null. */
export async function getOwnSubmission(
  db: Db,
  user: SessionUser,
  assignmentId: string,
): Promise<SubmissionDto | null> {
  const assignment = await getAssignmentRow(db, assignmentId);
  const access = await getCourseAccess(db, user, assignment.courseId, { checkVersion: false });
  if (access.relation !== "student") throw forbidden("Only enrolled students have submissions.");
  const [row] = await baseQuery(db)
    .where(and(eq(submissions.assignmentId, assignmentId), eq(submissions.studentId, user.id)))
    .limit(1);
  return row ? toDto(row) : null;
}

/** All of the signed-in student's submissions, newest first. */
export async function listOwnSubmissions(db: Db, user: SessionUser): Promise<SubmissionDto[]> {
  const rows = await baseQuery(db)
    .where(eq(submissions.studentId, user.id))
    .orderBy(desc(submissions.submittedAt));
  return rows.map(toDto);
}

export interface SubmitContext {
  assignmentId: string;
  courseId: string;
  dueAt: Date;
  allowLate: boolean;
}

/**
 * Everything that can be decided before the file is streamed (so a rejected
 * request never uploads anything): role, enrollment, deadline, BR-09.
 */
export async function authorizeSubmit(
  db: Db,
  user: SessionUser,
  assignmentId: string,
  now = new Date(),
): Promise<SubmitContext> {
  const assignment = await getAssignmentRow(db, assignmentId);
  const access = await getCourseAccess(db, user, assignment.courseId, { checkVersion: true });
  if (access.relation !== "student") {
    throw forbidden("Only students enrolled in this course can submit.");
  }
  assertDeadlineAllows(assignment, now, "submit");

  const [existing] = await db
    .select({ id: submissions.id })
    .from(submissions)
    .where(and(eq(submissions.assignmentId, assignmentId), eq(submissions.studentId, user.id)))
    .limit(1);
  if (existing) {
    throw conflict("ALREADY_SUBMITTED", "Remove your current submission before submitting again.");
  }
  return {
    assignmentId,
    courseId: assignment.courseId,
    dueAt: assignment.dueAt,
    allowLate: assignment.allowLate,
  };
}

/** BR-07: after the deadline, submitting and removing both need late submissions on. */
function assertDeadlineAllows(
  a: { dueAt: Date; allowLate: boolean },
  now: Date,
  action: "submit" | "remove",
): void {
  if (now > a.dueAt && !a.allowLate) {
    throw apiError(
      403,
      "DEADLINE_PASSED",
      action === "submit"
        ? "The deadline has passed and late submissions are not allowed."
        : "The deadline has passed, so submissions can no longer be removed.",
    );
  }
}

/**
 * Records a submission after its file reached R2. The attachment row and the
 * submission row commit together in one batch. The caller deletes the object
 * if this throws. The deadline is re-checked here against the time the upload
 * finished, which is the authoritative moment (FR-05C).
 */
export async function recordSubmission(
  db: Db,
  user: SessionUser,
  ctx: SubmitContext,
  file: { id: string; storageKey: string; fileName: string; mimeType: string; sizeBytes: number },
  now = new Date(),
): Promise<SubmissionDto> {
  assertDeadlineAllows(ctx, now, "submit");
  const submissionId = crypto.randomUUID();
  try {
    await db.batch([
      db.insert(attachments).values({ ...file, uploaderId: user.id }),
      db.insert(submissions).values({
        id: submissionId,
        assignmentId: ctx.assignmentId,
        studentId: user.id,
        attachmentId: file.id,
        submittedAt: now,
        isLate: now > ctx.dueAt,
      }),
    ]);
  } catch (e) {
    // BR-09: two requests raced past the pre-check.
    if (pgErrorCode(e) === PG_UNIQUE_VIOLATION) {
      throw conflict("ALREADY_SUBMITTED", "Remove your current submission before submitting again.");
    }
    throw e;
  }
  return getById(db, submissionId);
}

/**
 * FR-05E / BR-09: a student removes their own submission. The row, its grade
 * and its attachment row go together. Returns the R2 key to delete.
 */
export async function withdrawSubmission(
  db: Db,
  user: SessionUser,
  assignmentId: string,
  submissionId: string,
  now = new Date(),
): Promise<{ storageKey: string }> {
  const assignment = await getAssignmentRow(db, assignmentId);
  const access = await getCourseAccess(db, user, assignment.courseId, { checkVersion: true });
  if (access.relation !== "student") throw forbidden("Only the submitting student can remove it.");

  const [row] = await db
    .select({
      studentId: submissions.studentId,
      attachmentId: submissions.attachmentId,
      storageKey: attachments.storageKey,
    })
    .from(submissions)
    .innerJoin(attachments, eq(attachments.id, submissions.attachmentId))
    .where(and(eq(submissions.id, submissionId), eq(submissions.assignmentId, assignmentId)))
    .limit(1);
  if (!row) throw notFound("Submission");
  if (row.studentId !== user.id) throw forbidden("You can only remove your own submission.");
  assertDeadlineAllows(assignment, now, "remove");

  await db.batch([
    db.delete(submissions).where(eq(submissions.id, submissionId)),
    db.delete(attachments).where(eq(attachments.id, row.attachmentId)),
  ]);
  return { storageKey: row.storageKey };
}

/** Teacher view: the assignment and every submission, oldest first. */
export async function listSubmissionsForGrading(
  db: Db,
  user: SessionUser,
  assignmentId: string,
): Promise<{ assignment: AssignmentDto; submissions: SubmissionDto[] }> {
  const assignment = await getAssignmentRow(db, assignmentId);
  const course = requireOwner(
    await getCourseAccess(db, user, assignment.courseId, { checkVersion: false }),
  );
  const files = await filesByAssignment(db, [assignment.id]);
  const rows = await baseQuery(db)
    .where(eq(submissions.assignmentId, assignmentId))
    .orderBy(asc(submissions.submittedAt));
  return {
    assignment: assignmentDto(assignment, course.title, files.get(assignment.id) ?? []),
    submissions: rows.map(toDto),
  };
}

/** FR-06A / BR-08: only the course teacher grades; a grade can be revised. */
export async function gradeSubmission(
  db: Db,
  user: SessionUser,
  assignmentId: string,
  submissionId: string,
  input: GradeSubmissionInput,
): Promise<SubmissionDto> {
  const assignment = await getAssignmentRow(db, assignmentId);
  requireOwner(await getCourseAccess(db, user, assignment.courseId, { checkVersion: true }));

  const [updated] = await db
    .update(submissions)
    .set({ score: String(input.score), feedback: input.feedback, gradedAt: sql`now()` })
    .where(and(eq(submissions.id, submissionId), eq(submissions.assignmentId, assignmentId)))
    .returning({ studentId: submissions.studentId });
  if (!updated) throw notFound("Submission");

  await db.insert(notifications).values({
    userId: updated.studentId,
    courseId: assignment.courseId,
    type: "submission_graded",
    body: `Your submission for "${assignment.title}" was graded.`,
  });
  return getById(db, submissionId);
}

