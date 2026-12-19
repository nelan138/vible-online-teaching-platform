import {
  assignmentAttachments,
  assignments,
  contentAttachments,
  contents,
  and,
  desc,
  eq,
  type Db,
} from "@vible/db";
import type {
  CreateAssignmentInput,
  CreateContentInput,
  SessionUser,
  UpdateAssignmentInput,
  UpdateContentInput,
} from "@vible/shared";
import { getCourseAccess, requireMember, requireOwner } from "./access";
import {
  assertAttachable,
  filesByAssignment,
  filesByContent,
  type FileDto,
} from "./attachments";
import { notFound } from "../utils/errors";

export interface ContentDto {
  id: string;
  courseId: string;
  courseName: string;
  /** The schema has no content kinds yet; every item is a material. */
  type: "material";
  name: string;
  description: string;
  publishedAt: string;
  files: FileDto[];
}

export interface AssignmentDto {
  id: string;
  courseId: string;
  courseName: string;
  name: string;
  description: string;
  createdAt: string;
  dueDate: string;
  allowLate: boolean;
  files: FileDto[];
}

type ContentRow = typeof contents.$inferSelect;
type AssignmentRow = typeof assignments.$inferSelect;

function contentDto(c: ContentRow, courseName: string, files: FileDto[]): ContentDto {
  return {
    id: c.id,
    courseId: c.courseId,
    courseName,
    type: "material",
    name: c.title,
    description: c.body,
    publishedAt: c.createdAt.toISOString(),
    files,
  };
}

export function assignmentDto(a: AssignmentRow, courseName: string, files: FileDto[]): AssignmentDto {
  return {
    id: a.id,
    courseId: a.courseId,
    courseName,
    name: a.title,
    description: a.description,
    createdAt: a.createdAt.toISOString(),
    dueDate: a.dueAt.toISOString(),
    allowLate: a.allowLate,
    files,
  };
}

async function getContentRow(db: Db, courseId: string, contentId: string): Promise<ContentRow> {
  const [row] = await db
    .select()
    .from(contents)
    .where(and(eq(contents.id, contentId), eq(contents.courseId, courseId)))
    .limit(1);
  if (!row) throw notFound("Material");
  return row;
}

async function getAssignmentInCourse(db: Db, courseId: string, assignmentId: string): Promise<AssignmentRow> {
  const [row] = await db
    .select()
    .from(assignments)
    .where(and(eq(assignments.id, assignmentId), eq(assignments.courseId, courseId)))
    .limit(1);
  if (!row) throw notFound("Assignment");
  return row;
}

async function oneContent(db: Db, courseId: string, courseName: string, contentId: string) {
  const row = await getContentRow(db, courseId, contentId);
  const files = await filesByContent(db, [row.id]);
  return contentDto(row, courseName, files.get(row.id) ?? []);
}

async function oneAssignment(db: Db, courseId: string, courseName: string, assignmentId: string) {
  const row = await getAssignmentInCourse(db, courseId, assignmentId);
  const files = await filesByAssignment(db, [row.id]);
  return assignmentDto(row, courseName, files.get(row.id) ?? []);
}

/** FR-04B: owner and approved students. */
export async function listContents(db: Db, user: SessionUser, courseId: string): Promise<ContentDto[]> {
  const course = requireMember(await getCourseAccess(db, user, courseId, { checkVersion: false }));
  const rows = await db
    .select()
    .from(contents)
    .where(eq(contents.courseId, courseId))
    .orderBy(desc(contents.createdAt));
  const files = await filesByContent(db, rows.map((r) => r.id));
  return rows.map((r) => contentDto(r, course.title, files.get(r.id) ?? []));
}

/** FR-04A / BR-05: owner only. The content and its file links commit together. */
export async function createContent(
  db: Db,
  user: SessionUser,
  courseId: string,
  input: CreateContentInput,
): Promise<ContentDto> {
  const course = requireOwner(await getCourseAccess(db, user, courseId, { checkVersion: true }));
  await assertAttachable(db, user, courseId, input.attachmentIds);

  const id = crypto.randomUUID();
  const ids: string[] = [...new Set(input.attachmentIds)];
  await db.batch([
    db.insert(contents).values({ id, courseId, title: input.name, body: input.description }),
    ...(ids.length
      ? [db.insert(contentAttachments).values(ids.map((attachmentId) => ({ contentId: id, attachmentId })))]
      : []),
  ]);
  return oneContent(db, courseId, course.title, id);
}

export async function updateContent(
  db: Db,
  user: SessionUser,
  courseId: string,
  contentId: string,
  input: UpdateContentInput,
): Promise<ContentDto> {
  const course = requireOwner(await getCourseAccess(db, user, courseId, { checkVersion: true }));
  await getContentRow(db, courseId, contentId);
  await assertAttachable(db, user, courseId, input.attachmentIds ?? []);

  const ids: string[] = [...new Set(input.attachmentIds ?? [])];
  const set = {
    ...(input.name !== undefined && { title: input.name }),
    ...(input.description !== undefined && { body: input.description }),
  };
  const statements = [
    ...(Object.keys(set).length ? [db.update(contents).set(set).where(eq(contents.id, contentId))] : []),
    ...(ids.length
      ? [
          db
            .insert(contentAttachments)
            .values(ids.map((attachmentId) => ({ contentId, attachmentId })))
            .onConflictDoNothing(),
        ]
      : []),
  ];
  if (statements.length) await db.batch(statements as [(typeof statements)[number], ...typeof statements]);
  return oneContent(db, courseId, course.title, contentId);
}

/** Detaches one file and keeps the material. The orphaned file is reconciled nightly. */
export async function detachContentFile(
  db: Db,
  user: SessionUser,
  courseId: string,
  contentId: string,
  attachmentId: string,
): Promise<void> {
  requireOwner(await getCourseAccess(db, user, courseId, { checkVersion: true }));
  await getContentRow(db, courseId, contentId);
  const removed = await db
    .delete(contentAttachments)
    .where(and(eq(contentAttachments.contentId, contentId), eq(contentAttachments.attachmentId, attachmentId)))
    .returning({ id: contentAttachments.attachmentId });
  if (removed.length === 0) throw notFound("File");
}

export async function deleteContent(
  db: Db,
  user: SessionUser,
  courseId: string,
  contentId: string,
): Promise<void> {
  requireOwner(await getCourseAccess(db, user, courseId, { checkVersion: true }));
  const removed = await db
    .delete(contents)
    .where(and(eq(contents.id, contentId), eq(contents.courseId, courseId)))
    .returning({ id: contents.id });
  if (removed.length === 0) throw notFound("Material");
}

// ---------------------------------------------------------------- assignments

export async function listAssignments(
  db: Db,
  user: SessionUser,
  courseId: string,
): Promise<AssignmentDto[]> {
  const course = requireMember(await getCourseAccess(db, user, courseId, { checkVersion: false }));
  const rows = await db
    .select()
    .from(assignments)
    .where(eq(assignments.courseId, courseId))
    .orderBy(desc(assignments.dueAt));
  const files = await filesByAssignment(db, rows.map((r) => r.id));
  return rows.map((r) => assignmentDto(r, course.title, files.get(r.id) ?? []));
}

export async function getAssignment(
  db: Db,
  user: SessionUser,
  courseId: string,
  assignmentId: string,
): Promise<AssignmentDto> {
  const course = requireMember(await getCourseAccess(db, user, courseId, { checkVersion: false }));
  return oneAssignment(db, courseId, course.title, assignmentId);
}

/** FR-05A / FR-05D. */
export async function createAssignment(
  db: Db,
  user: SessionUser,
  courseId: string,
  input: CreateAssignmentInput,
): Promise<AssignmentDto> {
  const course = requireOwner(await getCourseAccess(db, user, courseId, { checkVersion: true }));
  await assertAttachable(db, user, courseId, input.attachmentIds);

  const id = crypto.randomUUID();
  const ids: string[] = [...new Set(input.attachmentIds)];
  await db.batch([
    db.insert(assignments).values({
      id,
      courseId,
      title: input.name,
      description: input.description,
      dueAt: input.dueDate,
      allowLate: input.allowLate,
    }),
    ...(ids.length
      ? [db.insert(assignmentAttachments).values(ids.map((attachmentId) => ({ assignmentId: id, attachmentId })))]
      : []),
  ]);
  return oneAssignment(db, courseId, course.title, id);
}

export async function updateAssignment(
  db: Db,
  user: SessionUser,
  courseId: string,
  assignmentId: string,
  input: UpdateAssignmentInput,
): Promise<AssignmentDto> {
  const course = requireOwner(await getCourseAccess(db, user, courseId, { checkVersion: true }));
  await getAssignmentInCourse(db, courseId, assignmentId);
  await assertAttachable(db, user, courseId, input.attachmentIds ?? []);

  const ids: string[] = [...new Set(input.attachmentIds ?? [])];
  // `is_late` on existing submissions is fixed at submit time, so changing the
  // deadline here never rewrites it (FR-05C).
  const set = {
    ...(input.name !== undefined && { title: input.name }),
    ...(input.description !== undefined && { description: input.description }),
    ...(input.dueDate !== undefined && { dueAt: input.dueDate }),
    ...(input.allowLate !== undefined && { allowLate: input.allowLate }),
  };
  const statements = [
    ...(Object.keys(set).length
      ? [db.update(assignments).set(set).where(eq(assignments.id, assignmentId))]
      : []),
    ...(ids.length
      ? [
          db
            .insert(assignmentAttachments)
            .values(ids.map((attachmentId) => ({ assignmentId, attachmentId })))
            .onConflictDoNothing(),
        ]
      : []),
  ];
  if (statements.length) await db.batch(statements as [(typeof statements)[number], ...typeof statements]);
  return oneAssignment(db, courseId, course.title, assignmentId);
}

export async function detachAssignmentFile(
  db: Db,
  user: SessionUser,
  courseId: string,
  assignmentId: string,
  attachmentId: string,
): Promise<void> {
  requireOwner(await getCourseAccess(db, user, courseId, { checkVersion: true }));
  await getAssignmentInCourse(db, courseId, assignmentId);
  const removed = await db
    .delete(assignmentAttachments)
    .where(
      and(
        eq(assignmentAttachments.assignmentId, assignmentId),
        eq(assignmentAttachments.attachmentId, attachmentId),
      ),
    )
    .returning({ id: assignmentAttachments.attachmentId });
  if (removed.length === 0) throw notFound("File");
}

/** Submissions go with the assignment (cascade); their R2 objects are reconciled nightly. */
export async function deleteAssignment(
  db: Db,
  user: SessionUser,
  courseId: string,
  assignmentId: string,
): Promise<void> {
  requireOwner(await getCourseAccess(db, user, courseId, { checkVersion: true }));
  const removed = await db
    .delete(assignments)
    .where(and(eq(assignments.id, assignmentId), eq(assignments.courseId, courseId)))
    .returning({ id: assignments.id });
  if (removed.length === 0) throw notFound("Assignment");
}

