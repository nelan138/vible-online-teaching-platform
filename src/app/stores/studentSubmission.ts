import { assignments } from "~/data/temp/assignments";
import { submissions } from "~/data/temp/submissions";
import { users } from "~/data/temp/user";
import { enrollments } from "~/data/temp/enrollments";

function byId<T extends { id: string }>(rows: T[], id: string): T {
   const row = rows.find(item => item.id === id);
   if (!row) throw new Error(`Record not found: ${id}`);
   return row;
}

function removeWhere<T>(rows: T[], matches: (row: T) => boolean) {
   for (let i = rows.length - 1; i >= 0; i--) {
      if (matches(rows[i]!)) rows.splice(i, 1);
   }
}

function isApproved(courseId: string, studentId: string) {
   return enrollments.some(row =>
      row.courseId === courseId && row.studentId === studentId && row.status === "approved",
   );
}

type Upload = Omit<Attachment, "id" | "storageKey" | "uploadedAt">;

function attachment(file: Upload): Attachment {
   if (!Number.isSafeInteger(file.sizeBytes) || file.sizeBytes < 1 || file.sizeBytes > 20 * 1024 * 1024) {
      throw new Error("Attachment size must be between 1 byte and 20 MiB.");
   }
   const id = crypto.randomUUID();
   return { ...file, id, storageKey: `uploads/${id}`, uploadedAt: new Date().toISOString() };
}

type NewSubmission = Omit<Submission, "id" | "submittedAt" | "studentName" | "gradedAt" | "score" | "feedback" | "attachment">
   & { attachment: Upload };

function checkDeadline(assignment: Assignment, now: number) {
   if (!assignment.allowLate && now > Date.parse(assignment.dueDate)) {
      throw new Error("The submission deadline has passed.");
   }
}

const useStudentSubmissionStore = defineStore("student-submission", {
   state: () => ({
      assignmentId: null as string | null,
      studentId: null as string | null,
      submission: null as Submission | null,
      listedStudentId: null as string | null,
      studentSubmissions: [] as Submission[],
   }),
   actions: {
      loadForStudent(studentId: string) {
         this.listedStudentId = studentId;
         this.studentSubmissions = submissions.filter(row => row.studentId === studentId);
      },

      async load(assignmentId: string, studentId: string) {
         this.assignmentId = assignmentId;
         this.studentId = studentId;
         this.submission = submissions.find(row =>
            row.assignmentId === assignmentId && row.studentId === studentId,
         ) ?? null;
      },

      async add(params: NewSubmission) {
         const assignment = byId(assignments, params.assignmentId);
         const student = byId(users, params.studentId);
         if (!isApproved(assignment.courseId, student.id)) throw new Error("Approved enrollment is required.");
         if (submissions.some(row => row.assignmentId === assignment.id && row.studentId === student.id)) {
            throw new Error("This student already has a submission for the assignment.");
         }
         const now = Date.now();
         checkDeadline(assignment, now);
         const submission: Submission = {
            ...params, id: crypto.randomUUID(), studentName: student.name, attachment: attachment(params.attachment),
            submittedAt: new Date(now).toISOString(), score: null, feedback: null, gradedAt: null,
         };
         submissions.push(submission);
         if (this.listedStudentId === student.id) this.studentSubmissions.push(submission);
         if (this.assignmentId === assignment.id && this.studentId === student.id) this.submission = submission;
         return submission;
      },

      async delete(id: string) {
         const submission = byId(submissions, id);
         checkDeadline(byId(assignments, submission.assignmentId), Date.now());
         removeWhere(submissions, row => row.id === id);
         removeWhere(this.studentSubmissions, row => row.id === id);
         if (this.submission?.id === id) this.submission = null;
      },
   },
});

export { useStudentSubmissionStore };
