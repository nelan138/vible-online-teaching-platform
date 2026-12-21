const useCourseEnrollmentsStore = defineStore("course-enrollments", {
   state: () => ({ courseId: null as string | null, enrollments: [] as Enrollment[] }),
   actions: {
      async load(courseId: string) {
         this.courseId = courseId;
         this.enrollments = await useApi()<Enrollment[]>(`/api/courses/${courseId}/enrollments`);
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
         if (this.courseId === courseId) await this.load(courseId);
         return result;
      },

      async delete(courseId: string, studentId: string) {
         await useApi()(`/api/courses/${courseId}/enrollments/${studentId}`, { method: "DELETE" });
         if (this.courseId === courseId) this.enrollments = this.enrollments.filter(row => row.studentId !== studentId);
      },
   },
});

export { useCourseEnrollmentsStore };
