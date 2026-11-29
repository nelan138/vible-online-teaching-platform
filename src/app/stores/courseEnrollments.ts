import { enrollments } from "~/data/temp/enrollments";

export const useCourseEnrollmentsStore = defineStore("course-enrollments", {
   state: () => ({
      enrollments: [] as Enrollment[],
   }),
   actions: {
      loadEnrollments(courseId: string) {
         this.enrollments = enrollments.filter(
            (enrollment) => enrollment.courseId === courseId,
         );
      },
   },
});
