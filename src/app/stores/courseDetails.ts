import { courses } from "~/data/temp/courses";

const useCourseDetailsStore = defineStore("course-details", {
   state: () => ({ course: null as Course | null }),
   actions: {
      async load(courseId: string) {
         this.course = courses.find(course => course.id === courseId) ?? null;
      },
   },
});

export { useCourseDetailsStore };
