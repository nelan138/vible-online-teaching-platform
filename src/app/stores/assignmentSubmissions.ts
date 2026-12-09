import { byId, fixtures, replace } from "./internal/fixtures";

type Grade = { score: number; feedback: Submission["feedback"] };

const useAssignmentSubmissionsStore = defineStore("assignment-submissions", {
   state: () => ({ assignmentId: null as string | null, submissions: [] as Submission[] }),
   actions: {
      async load(assignmentId: string) {
         this.assignmentId = assignmentId;
         this.submissions = fixtures().submissions.filter(row => row.assignmentId === assignmentId);
      },

      async grade(id: string, params: Grade) {
         const db = fixtures();
         if (!Number.isFinite(params.score)) throw new Error("A numeric score is required.");
         const submission = { ...byId(db.submissions, id), ...params, gradedAt: new Date().toISOString() };
         db.submissions = replace(db.submissions, submission);
         this.submissions = replace(this.submissions, submission);
         return submission;
      },
   },
});

export { useAssignmentSubmissionsStore };
