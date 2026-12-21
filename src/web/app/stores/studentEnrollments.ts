import { beginLoad } from "../utils/latestLoad";
const useStudentEnrollmentsStore = defineStore("student-enrollments", {
   state: () => ({ studentId: null as string | null, enrollments: [] as Enrollment[] }),
   actions: {
      async load(studentId: string) {
         const current = beginLoad(this);
         if (this.studentId !== studentId) this.enrollments = [];
         this.studentId = studentId;
         const rows = await useApi()<Enrollment[]>("/api/enrollments");
         if (current()) this.enrollments = rows;
      },

      /** Requests to join; a rejected student may ask again, so an existing row is replaced. */
      async add(studentId: string, inviteCode: string) {
         const enrollment = await useApi()<Enrollment>("/api/enrollments", {
            method: "POST",
            body: { inviteCode },
         });
         this.enrollments = [
            ...this.enrollments.filter(row => row.courseId !== enrollment.courseId),
            enrollment,
         ];
         return enrollment;
      },
   },
});

export { useStudentEnrollmentsStore };
