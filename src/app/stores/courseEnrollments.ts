import { fixtures } from "./internal/fixtures";

function getIndex(rows: Enrollment[], courseId: string, studentId: string) {
   const index = rows.findIndex(row => row.courseId === courseId && row.studentId === studentId);
   if (index === -1) throw new Error("Enrollment not found.");
   return index;
}

function review(courseId: string, studentId: string, status: "approved" | "rejected") {
   const rows = fixtures().enrollments;
   const index = getIndex(rows, courseId, studentId);
   const current = rows[index]!;
   if (current.status !== "pending") throw new Error("Only pending requests can be reviewed.");
   const result: Enrollment = status === "approved"
      ? { ...current, status, enrolledAt: new Date().toISOString() }
      : { ...current, status, enrolledAt: null };
   rows[index] = result;
   return result;
}

const useCourseEnrollmentsStore = defineStore("course-enrollments", {
   state: () => ({ courseId: null as string | null, enrollments: [] as Enrollment[] }),
   actions: {
      async load(courseId: string) {
         this.courseId = courseId;
         this.enrollments = fixtures().enrollments.filter(row => row.courseId === courseId);
      },

      async approve(courseId: string, studentId: string) {
         const result = review(courseId, studentId, "approved");
         if (this.courseId === courseId) await this.load(courseId);
         return result;
      },

      async reject(courseId: string, studentId: string) {
         const result = review(courseId, studentId, "rejected");
         if (this.courseId === courseId) await this.load(courseId);
         return result;
      },

      async delete(courseId: string, studentId: string) {
         const rows = fixtures().enrollments;
         rows.splice(getIndex(rows, courseId, studentId), 1);
         if (this.courseId === courseId) this.enrollments = this.enrollments.filter(row => row.studentId !== studentId);
      },
   },
});

export { useCourseEnrollmentsStore };
