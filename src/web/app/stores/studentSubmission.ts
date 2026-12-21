import { beginLoad } from "../utils/latestLoad";
type NewSubmission = { assignmentId: string; attachment: File };

const useStudentSubmissionStore = defineStore("student-submission", {
   state: () => ({
      assignmentId: null as string | null,
      studentId: null as string | null,
      submission: null as Submission | null,
      listedStudentId: null as string | null,
      studentSubmissions: [] as Submission[],
   }),
   actions: {
      async loadForStudent(studentId: string) {
         const current = beginLoad(this);
         if (this.listedStudentId !== studentId) this.studentSubmissions = [];
         this.listedStudentId = studentId;
         const rows = await useApi()<Submission[]>("/api/submissions");
         if (current()) this.studentSubmissions = rows;
      },

      async load(assignmentId: string, studentId: string) {
         this.assignmentId = assignmentId;
         this.studentId = studentId;
         this.submission = null;
         const row = (await useApi()<Submission | null>(`/api/assignments/${assignmentId}/submissions/me`)) ?? null;
         if (this.assignmentId === assignmentId && this.studentId === studentId) this.submission = row;
      },

      /** One request stores the file and the rows (NFR-06); the server enforces BR-07 and BR-09. */
      async add({ assignmentId, attachment }: NewSubmission) {
         const submission = await uploadFile<Submission>(`/api/assignments/${assignmentId}/submissions/me`, attachment);
         this.studentSubmissions = [...this.studentSubmissions.filter(row => row.assignmentId !== assignmentId), submission];
         if (this.assignmentId === assignmentId) this.submission = submission;
         return submission;
      },

      async delete(id: string) {
         const submission = this.studentSubmissions.find(row => row.id === id)
            ?? (this.submission?.id === id ? this.submission : undefined);
         if (!submission) throw new Error("This submission is not loaded.");
         await useApi()(`/api/assignments/${submission.assignmentId}/submissions/${id}`, { method: "DELETE" });
         this.studentSubmissions = this.studentSubmissions.filter(row => row.id !== id);
         if (this.submission?.id === id) this.submission = null;
      },
   },
});

export { useStudentSubmissionStore };
