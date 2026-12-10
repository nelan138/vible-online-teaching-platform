import { submissions } from "~/data/temp/submissions";
import { byId, replace } from "./internal/helpers";

type Grade = { score: number; feedback: Submission["feedback"] };

const useAssignmentSubmissionsStore = defineStore("assignment-submissions", {
   state: () => ({ assignmentId: null as string | null, submissions: [] as Submission[] }),
   actions: {
      async load(assignmentId: string) {
         this.assignmentId = assignmentId;
         this.submissions = submissions.filter(row => row.assignmentId === assignmentId);
      },

      async grade(id: string, params: Grade) {
         if (!Number.isFinite(params.score)) throw new Error("A numeric score is required.");
         const submission = { ...byId(submissions, id), ...params, gradedAt: new Date().toISOString() };
         replace(submissions, submission);
         replace(this.submissions, submission);
         return submission;
      },
   },
});

export { useAssignmentSubmissionsStore };
