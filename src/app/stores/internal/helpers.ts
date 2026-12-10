import { enrollments } from "~/data/temp/enrollments";

export function byId<T extends { id: string }>(rows: T[], id: string): T {
   const row = rows.find(item => item.id === id);
   if (!row) throw new Error(`Record not found: ${id}`);
   return row;
}

export function replace<T extends { id: string }>(rows: T[], row: T) {
   const index = rows.findIndex(item => item.id === row.id);
   if (index !== -1) rows[index] = row;
}

export function removeWhere<T>(rows: T[], matches: (row: T) => boolean) {
   for (let i = rows.length - 1; i >= 0; i--) {
      if (matches(rows[i]!)) rows.splice(i, 1);
   }
}

export function isApproved(courseId: string, studentId: string) {
   return enrollments.some(row =>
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
