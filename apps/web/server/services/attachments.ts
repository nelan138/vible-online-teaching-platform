import {
  and,
  assignmentAttachments,
  assignments,
  attachments,
  contentAttachments,
  contents,
  courses,
  eq,
  inArray,
  like,
  notInArray,
  submissions,
  type Db,
} from "@vible/db";
import type { SessionUser } from "@vible/shared";
import { getCourseAccess } from "./access";
import { apiError, forbidden, notFound } from "../utils/errors";

export interface FileDto {
  id: string;
  storageKey: string;
  name: string;
  uploadedAt: string;
  mimeType: string;
  sizeBytes: number;
}

export function toFileDto(a: typeof attachments.$inferSelect): FileDto {
  return {
    id: a.id,
    storageKey: a.storageKey,
    name: a.fileName,
    uploadedAt: a.createdAt.toISOString(),
    mimeType: a.mimeType,
    sizeBytes: a.sizeBytes,
  };
}

/** ADR-004 section 3: every segment is server-generated. */
export const courseFileKey = (courseId: string, attachmentId: string) =>
  `courses/${courseId}/attachments/${attachmentId}.bin`;
export const submissionFileKey = (assignmentId: string, studentId: string, attachmentId: string) =>
  `assignments/${assignmentId}/submissions/${studentId}/${attachmentId}.bin`;

export async function insertAttachment(
  db: Db,
  row: typeof attachments.$inferInsert,
): Promise<FileDto> {
  const [created] = await db.insert(attachments).values(row).returning();
  return toFileDto(created!);
}

/**
 * Checks that every id is a file this user uploaded into this course and that
 * nothing else uses it yet, so one teacher cannot attach another's files.
 */
export async function assertAttachable(
  db: Db,
  user: SessionUser,
  courseId: string,
  ids: readonly string[],
): Promise<void> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return;
  const usable = await db
    .select({ id: attachments.id })
    .from(attachments)
    .where(
      and(
        inArray(attachments.id, unique),
        eq(attachments.uploaderId, user.id),
        like(attachments.storageKey, `courses/${courseId}/%`),
        notInArray(
          attachments.id,
          db.select({ id: contentAttachments.attachmentId }).from(contentAttachments),
        ),
        notInArray(
          attachments.id,
          db.select({ id: assignmentAttachments.attachmentId }).from(assignmentAttachments),
        ),
      ),
    );
  if (usable.length !== unique.length) {
    throw apiError(400, "INVALID_ATTACHMENT", "One or more files are unknown or already in use.");
  }
}

/** Files for a set of parents, grouped by parent id. */
export async function filesByContent(db: Db, contentIds: string[]): Promise<Map<string, FileDto[]>> {
  const map = new Map<string, FileDto[]>();
  if (contentIds.length === 0) return map;
  const rows = await db
    .select({ parentId: contentAttachments.contentId, file: attachments })
    .from(contentAttachments)
    .innerJoin(attachments, eq(attachments.id, contentAttachments.attachmentId))
    .where(inArray(contentAttachments.contentId, contentIds))
    .orderBy(attachments.createdAt);
  for (const r of rows) map.set(r.parentId, [...(map.get(r.parentId) ?? []), toFileDto(r.file)]);
  return map;
}

export async function filesByAssignment(
  db: Db,
  assignmentIds: string[],
): Promise<Map<string, FileDto[]>> {
  const map = new Map<string, FileDto[]>();
  if (assignmentIds.length === 0) return map;
  const rows = await db
    .select({ parentId: assignmentAttachments.assignmentId, file: attachments })
    .from(assignmentAttachments)
    .innerJoin(attachments, eq(attachments.id, assignmentAttachments.attachmentId))
    .where(inArray(assignmentAttachments.assignmentId, assignmentIds))
    .orderBy(attachments.createdAt);
  for (const r of rows) map.set(r.parentId, [...(map.get(r.parentId) ?? []), toFileDto(r.file)]);
  return map;
}

/**
 * Download authorization (BR-04, ADR-004 section 3). A file is readable by:
 *  - the course owner or an approved student, when it belongs to material or an assignment;
 *  - the submitting student or the course owner, when it is a submission;
 *  - its uploader, while it is not attached to anything yet.
 */
export async function authorizeDownload(
  db: Db,
  user: SessionUser,
  attachmentId: string,
): Promise<typeof attachments.$inferSelect> {
  const [file] = await db.select().from(attachments).where(eq(attachments.id, attachmentId)).limit(1);
  if (!file) throw notFound("File");

  const [viaContent] = await db
    .select({ courseId: contents.courseId })
    .from(contentAttachments)
    .innerJoin(contents, eq(contents.id, contentAttachments.contentId))
    .where(eq(contentAttachments.attachmentId, attachmentId))
    .limit(1);
  const [viaAssignment] = await db
    .select({ courseId: assignments.courseId })
    .from(assignmentAttachments)
    .innerJoin(assignments, eq(assignments.id, assignmentAttachments.assignmentId))
    .where(eq(assignmentAttachments.attachmentId, attachmentId))
    .limit(1);
  const courseId = viaContent?.courseId ?? viaAssignment?.courseId;
  if (courseId) {
    const access = await getCourseAccess(db, user, courseId, { checkVersion: false });
    if (access.relation === "none") throw forbidden("You are not a member of this course.");
    return file;
  }

  const [viaSubmission] = await db
    .select({ studentId: submissions.studentId, teacherId: courses.teacherId })
    .from(submissions)
    .innerJoin(assignments, eq(assignments.id, submissions.assignmentId))
    .innerJoin(courses, eq(courses.id, assignments.courseId))
    .where(eq(submissions.attachmentId, attachmentId))
    .limit(1);
  if (viaSubmission) {
    if (viaSubmission.studentId === user.id || viaSubmission.teacherId === user.id) return file;
    throw forbidden();
  }

  if (file.uploaderId === user.id) return file;
  throw forbidden();
}

/** Content-Disposition per RFC 6266 / RFC 5987 (keeps Vietnamese names intact). */
export function contentDisposition(fileName: string): string {
  const ascii = fileName
    .replace(/[^\x20-\x7e]/g, "_")
    .replace(/["\\]/g, "\\$&");
  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}
