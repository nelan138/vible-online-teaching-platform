import { contents } from "~/data/temp/contents";
import { courses } from "~/data/temp/courses";
import { attachment, removeWhere, byId, type Upload } from "./internal/helpers";

type NewContent = Omit<Content, "id" | "courseName" | "publishedAt" | "files"> & { files: Upload[] };

const useCourseContentsStore = defineStore("course-contents", {
   state: () => ({ courseId: null as string | null, contents: [] as Content[] }),
   actions: {
      async load(courseId: string) {
         this.courseId = courseId;
         this.contents = contents.filter(row => row.courseId === courseId);
      },

      async add(params: NewContent) {
         const course = byId(courses, params.courseId);
         const content: Content = {
            ...params, id: crypto.randomUUID(), courseName: course.name,
            publishedAt: new Date().toISOString(), files: params.files.map(attachment),
         };
         contents.push(content);
         if (this.courseId === course.id) this.contents.push(content);
         return content;
      },

      async delete(id: string) {
         byId(contents, id);
         removeWhere(contents, row => row.id === id);
         this.contents = this.contents.filter(row => row.id !== id);
      },
   },
});

export { useCourseContentsStore };
