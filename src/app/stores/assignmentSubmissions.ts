import { assignments } from "~/data/temp/assignments";
import { courses } from "~/data/temp/courses";
import { submissions } from "~/data/temp/submissions";

type ReviewContext = { courseId: string; assignmentId: string; user: User };

function requireAssignment({ courseId, assignmentId, user }: ReviewContext) {
   const course = courses.find(row => row.id === courseId);
   if (!course) throw createError({ statusCode: 404, statusMessage: "Course not found" });
   if (user.role !== "teacher" || course.teacherId !== user.id) {
      throw createError({ statusCode: 403, statusMessage: "Only the course teacher can review submissions" });
   }
   const assignment = assignments.find(row => row.id === assignmentId && row.courseId === courseId);
   if (!assignment) throw createError({ statusCode: 404, statusMessage: "Assignment not found" });
   return assignment;
}

function replace<T extends { id: string }>(rows: T[], row: T) {
   const index = rows.findIndex(item => item.id === row.id);
   if (index !== -1) rows[index] = row;
}

type Grade = { score: number; feedback: Submission["feedback"] };

const useAssignmentSubmissionsStore = defineStore("assignment-submissions", {
   state: () => ({ assignmentId: null as string | null, submissions: [] as Submission[] }),
   actions: {
      async load(context: ReviewContext) {
         const assignment = requireAssignment(context);
         this.assignmentId = assignment.id;
         this.submissions = submissions.filter(row => row.assignmentId === assignment.id);
         return assignment;
      },

      async grade(context: ReviewContext, id: string, params: Grade) {
         const assignment = requireAssignment(context);
         const current = submissions.find(row => row.id === id && row.assignmentId === assignment.id);
         if (!current) throw new Error("Submission not found for this assignment.");
         if (!Number.isFinite(params.score)) throw new Error("A numeric score is required.");
         const submission = { ...current, ...params, gradedAt: new Date().toISOString() };
         replace(submissions, submission);
         replace(this.submissions, submission);
         return submission;
      },
   },
});

export { useAssignmentSubmissionsStore };
