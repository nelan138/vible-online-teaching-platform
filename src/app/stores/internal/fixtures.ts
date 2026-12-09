import { getActivePinia, type Pinia } from "pinia";
import { users } from "~/data/temp/user";
import { courses } from "~/data/temp/courses";
import { enrollments } from "~/data/temp/enrollments";
import { contents } from "~/data/temp/contents";
import { assignments } from "~/data/temp/assignments";
import { submissions } from "~/data/temp/submissions";
import { discussionPosts } from "~/data/temp/discussionPosts";
import { notifications } from "~/data/temp/notifications";

const seed = { users, courses, enrollments, contents, assignments, submissions, discussionPosts, notifications };
const sessions = new WeakMap<Pinia, typeof seed>();

// All views in a Pinia instance share writes. Separate SSR requests start with fresh fixtures.
export function fixtures() {
   const pinia = getActivePinia();
   if (!pinia) throw new Error("Fixture access requires an active Pinia instance.");
   let data = sessions.get(pinia);
   if (!data) {
      data = structuredClone(seed);
      for (const course of data.courses) course.inviteCode ??= course.id;
      sessions.set(pinia, data);
   }
   return data;
}

export function byId<T extends { id: string }>(rows: T[], id: string): T {
   const row = rows.find(item => item.id === id);
   if (!row) throw new Error(`Record not found: ${id}`);
   return row;
}

export function replace<T extends { id: string }>(rows: T[], row: T) {
   return rows.map(item => item.id === row.id ? row : item);
}

export function isApproved(courseId: string, studentId: string) {
   return fixtures().enrollments.some(row =>
      row.courseId === courseId && row.studentId === studentId && row.status === "approved",
   );
}

export type Upload = Omit<Attachment, "id" | "storageKey" | "uploadedAt">;

export function attachment(file: Upload): Attachment {
   if (!Number.isSafeInteger(file.sizeBytes) || file.sizeBytes < 1 || file.sizeBytes > 20 * 1024 * 1024) {
      throw new Error("Attachment size must be between 1 byte and 20 MiB.");
   }
   const id = crypto.randomUUID();
   return { ...file, id, storageKey: `uploads/${id}`, uploadedAt: new Date().toISOString() };
}
