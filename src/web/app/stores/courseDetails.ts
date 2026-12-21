import { beginLoad } from "../utils/latestLoad";
const useCourseDetailsStore = defineStore("course-details", {
   state: () => ({ course: null as Course | null }),
   actions: {
      async download(attachmentId: string) {
         // Let $fetch distinguish binary files from JSON errors for session refresh.
         return useApi()<Blob>(`/api/attachments/${attachmentId}`);
      },

      /** `course` is `null` when the course does not exist or the user may not see it. */
      async load(courseId: string) {
         const current = beginLoad(this);
         this.course = null;
         try {
            const course = await useApi()<Course>(`/api/courses/${courseId}`);
            if (current()) this.course = course;
         } catch (error) {
            if (!current()) return;
            if (error instanceof ApiError && [403, 404].includes(error.statusCode)) this.course = null;
            else throw error;
         }
      },
   },
});

export { useCourseDetailsStore };
