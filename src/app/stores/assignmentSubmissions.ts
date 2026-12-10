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
