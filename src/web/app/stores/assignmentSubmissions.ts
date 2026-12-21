type ReviewContext = { courseId: string; assignmentId: string };
type Grade = { score: number; feedback: Submission["feedback"] };

const useAssignmentSubmissionsStore = defineStore("assignment-submissions", {
   state: () => ({ assignmentId: null as string | null, submissions: [] as Submission[] }),
   actions: {
      /** Only the course teacher may call this; the server answers 403 otherwise. */
      async load({ assignmentId }: ReviewContext) {
         const result = await useApi()<{ assignment: Assignment; submissions: Submission[] }>(
            `/api/assignments/${assignmentId}/submissions`,
         );
         this.assignmentId = result.assignment.id;
         this.submissions = result.submissions;
         return result.assignment;
      },

      async grade({ assignmentId }: ReviewContext, id: string, params: Grade) {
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
