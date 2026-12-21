import { beginLoad } from "../utils/latestLoad";
type ReviewContext = { courseId: string; assignmentId: string };
type Grade = { score: number; feedback: Submission["feedback"] };

const useAssignmentSubmissionsStore = defineStore("assignment-submissions", {
   state: () => ({ assignmentId: null as string | null, submissions: [] as Submission[] }),
   actions: {
      /** Only the course teacher may call this; the server answers 403 otherwise. */
      async load({ courseId, assignmentId }: ReviewContext) {
         const current = beginLoad(this);
         this.assignmentId = null;
         this.submissions = [];
         const result = await useApi()<{ assignment: Assignment; submissions: Submission[] }>(
            `/api/assignments/${assignmentId}/submissions`,
         );
         if (result.assignment.courseId !== courseId || result.assignment.id !== assignmentId) {
            throw new Error("This assignment does not belong to the selected course.");
         }
         if (!current()) return result.assignment;
         this.assignmentId = assignmentId;
         this.submissions = result.submissions;
         return result.assignment;
      },

      async grade({ assignmentId }: ReviewContext, id: string, params: Grade) {
         if (assignmentId !== this.assignmentId || !this.submissions.some(row => row.id === id)) {
            throw new Error("This submission is no longer loaded.");
         }
         if (!Number.isFinite(params.score)) throw new Error("A numeric score is required.");
         const submission = await useApi()<Submission>(`/api/assignments/${assignmentId}/submissions/${id}`, {
            method: "PATCH",
            body: params,
         });
         const index = this.submissions.findIndex(row => row.id === id);
         if (index !== -1) this.submissions[index] = submission;
         return submission;
      },
   },
});

export { useAssignmentSubmissionsStore };
