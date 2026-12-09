import { attachment, byId, fixtures, type Upload } from "./internal/fixtures";

type NewContent = Omit<Content, "id" | "courseName" | "publishedAt" | "files"> & { files: Upload[] };

const useCourseContentsStore = defineStore("course-contents", {
   state: () => ({ courseId: null as string | null, contents: [] as Content[] }),
   actions: {
      async load(courseId: string) {
         this.courseId = courseId;
         this.contents = fixtures().contents.filter(row => row.courseId === courseId);
      },

      async add(params: NewContent) {
         const db = fixtures();
         const course = byId(db.courses, params.courseId);
         const content: Content = {
            ...params, id: crypto.randomUUID(), courseName: course.name,
            publishedAt: new Date().toISOString(), files: params.files.map(attachment),
         };
         db.contents.push(content);
         if (this.courseId === course.id) this.contents.push(content);
         return content;
      },

      async delete(id: string) {
         const db = fixtures();
         byId(db.contents, id);
         db.contents = db.contents.filter(row => row.id !== id);
         this.contents = this.contents.filter(row => row.id !== id);
      },
   },
});

export { useCourseContentsStore };
