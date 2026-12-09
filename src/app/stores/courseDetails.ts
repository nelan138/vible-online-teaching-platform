import { fixtures } from "./internal/fixtures";

const useCourseDetailsStore = defineStore("course-details", {
   state: () => ({ course: null as Course | null }),
   actions: {
      async load(courseId: string) {
         this.course = fixtures().courses.find(course => course.id === courseId) ?? null;
      },
   },
});

export { useCourseDetailsStore };
