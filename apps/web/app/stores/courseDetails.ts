const useCourseDetailsStore = defineStore("course-details", {
   state: () => ({ course: null as Course | null }),
   actions: {
      /** `course` is `null` when the course does not exist or the user may not see it. */
      async load(courseId: string) {
         try {
            this.course = await useApi()<Course>(`/api/courses/${courseId}`);
         } catch (error) {
            if (error instanceof ApiError && [403, 404].includes(error.statusCode)) this.course = null;
            else throw error;
         }
      },
   },
});

export { useCourseDetailsStore };
