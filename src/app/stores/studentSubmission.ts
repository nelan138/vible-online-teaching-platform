import { attachment, byId, fixtures, isApproved, type Upload } from "./internal/fixtures";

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
   }),
   actions: {
      async load(assignmentId: string, studentId: string) {
         this.assignmentId = assignmentId;
         this.studentId = studentId;
         this.submission = fixtures().submissions.find(row =>
            row.assignmentId === assignmentId && row.studentId === studentId,
         ) ?? null;
      },

      async add(params: NewSubmission) {
         const db = fixtures();
         const assignment = byId(db.assignments, params.assignmentId);
         const student = byId(db.users, params.studentId);
         if (!isApproved(assignment.courseId, student.id)) throw new Error("Approved enrollment is required.");
         if (db.submissions.some(row => row.assignmentId === assignment.id && row.studentId === student.id)) {
            throw new Error("This student already has a submission for the assignment.");
         }
         const now = Date.now();
         checkDeadline(assignment, now);
         const submission: Submission = {
            ...params, id: crypto.randomUUID(), studentName: student.name, attachment: attachment(params.attachment),
            submittedAt: new Date(now).toISOString(), score: null, feedback: null, gradedAt: null,
         };
         db.submissions.push(submission);
         if (this.assignmentId === assignment.id && this.studentId === student.id) this.submission = submission;
         return submission;
      },

      async delete(id: string) {
         const db = fixtures();
         const submission = byId(db.submissions, id);
         checkDeadline(byId(db.assignments, submission.assignmentId), Date.now());
         db.submissions = db.submissions.filter(row => row.id !== id);
         if (this.submission?.id === id) this.submission = null;
      },
   },
});

export { useStudentSubmissionStore };
