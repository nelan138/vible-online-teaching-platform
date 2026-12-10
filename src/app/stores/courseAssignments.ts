import { assignments } from "~/data/temp/assignments";
import { courses } from "~/data/temp/courses";
import { submissions } from "~/data/temp/submissions";

function byId<T extends { id: string }>(rows: T[], id: string): T {
   const row = rows.find(item => item.id === id);
   if (!row) throw new Error(`Record not found: ${id}`);
   return row;
}

function replace<T extends { id: string }>(rows: T[], row: T) {
   const index = rows.findIndex(item => item.id === row.id);
   if (index !== -1) rows[index] = row;
}

function removeWhere<T>(rows: T[], matches: (row: T) => boolean) {
   for (let i = rows.length - 1; i >= 0; i--) {
      if (matches(rows[i]!)) rows.splice(i, 1);
   }
}

type Upload = Omit<Attachment, "id" | "storageKey" | "uploadedAt">;

function attachment(file: Upload): Attachment {
   if (!Number.isSafeInteger(file.sizeBytes) || file.sizeBytes < 1 || file.sizeBytes > 20 * 1024 * 1024) {
      throw new Error("Attachment size must be between 1 byte and 20 MiB.");
   }
   const id = crypto.randomUUID();
   return { ...file, id, storageKey: `uploads/${id}`, uploadedAt: new Date().toISOString() };
}

type NewAssignment = Omit<Assignment, "id" | "courseName" | "createdAt" | "files"> & { files: Upload[] };
type AssignmentChanges = Partial<Pick<Assignment, "name" | "description" | "dueDate" | "allowLate" | "files">>;

function checkDueDate(dueDate: string) {
   if (!Number.isFinite(Date.parse(dueDate))) throw new Error("A valid due date is required.");
}

const useCourseAssignmentsStore = defineStore("course-assignments", {
   state: () => ({ courseId: null as string | null, assignments: [] as Assignment[] }),
   actions: {
      async load(courseId: string) {
         this.courseId = courseId;
         this.assignments = assignments.filter(row => row.courseId === courseId);
      },

      async add(params: NewAssignment) {
         const course = byId(courses, params.courseId);
         checkDueDate(params.dueDate);
         const assignment: Assignment = {
            ...params, id: crypto.randomUUID(), courseName: course.name,
            createdAt: new Date().toISOString(), files: params.files.map(attachment),
         };
         assignments.push(assignment);
         if (this.courseId === course.id) this.assignments.push(assignment);
         return assignment;
      },

      async update(id: string, params: AssignmentChanges) {
         const assignment = { ...byId(assignments, id), ...params };
         checkDueDate(assignment.dueDate);
         replace(assignments, assignment);
         replace(this.assignments, assignment);
         return assignment;
      },

      async removeAttachments(id: string, fileIds: string[]) {
         const { files } = byId(assignments, id);
         await this.update(id, { files: files.filter(file => !fileIds.includes(file.id)) });
      },

      async delete(id: string) {
         byId(assignments, id);
         removeWhere(submissions, row => row.assignmentId === id);
         removeWhere(assignments, row => row.id === id);
         this.assignments = this.assignments.filter(row => row.id !== id);
      },
   },
});

export { useCourseAssignmentsStore };
