import { beginLoad } from "../utils/latestLoad";
const useCourseEnrollmentsStore = defineStore("course-enrollments", {
   state: () => ({
      courseId: null as string | null,
      enrollments: [] as Enrollment[],
      participants: [] as CourseParticipant[],
   }),
   actions: {
      async load(courseId: string) {
         const current = beginLoad(this);
         this.enrollments = [];
         this.participants = [];
         this.courseId = courseId;
         const rows = await useApi()<Enrollment[]>(`/api/courses/${courseId}/enrollments`);
         if (current()) this.enrollments = rows;
      },

      async loadParticipants(courseId: string) {
         const current = beginLoad(this);
         this.enrollments = [];
         this.participants = [];
         this.courseId = courseId;
         const rows = await useApi()<CourseParticipant[]>(`/api/courses/${courseId}/participants`);
         if (current()) this.participants = rows;
      },

      async approve(courseId: string, studentId: string) {
         return this.review(courseId, studentId, "approved");
      },

      async reject(courseId: string, studentId: string) {
         return this.review(courseId, studentId, "rejected");
      },

      async review(courseId: string, studentId: string, status: "approved" | "rejected") {
         const result = await useApi()<Enrollment>(`/api/courses/${courseId}/enrollments/${studentId}`, {
            method: "PATCH",
            body: { status },
         });
         if (this.courseId === courseId) {
            this.enrollments = this.enrollments.map(row => row.studentId === studentId ? result : row);
         }
         return result;
      },

      async delete(courseId: string, studentId: string) {
         await useApi()(`/api/courses/${courseId}/enrollments/${studentId}`, { method: "DELETE" });
         if (this.courseId === courseId) this.enrollments = this.enrollments.filter(row => row.studentId !== studentId);
      },
   },
});

export { useCourseEnrollmentsStore };
