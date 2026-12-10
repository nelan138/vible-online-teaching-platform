import { contents } from "~/data/temp/contents";
import { courses } from "~/data/temp/courses";

function byId<T extends { id: string }>(rows: T[], id: string): T {
   const row = rows.find(item => item.id === id);
   if (!row) throw new Error(`Record not found: ${id}`);
   return row;
}

function removeWhere<T>(rows: T[], matches: (row: T) => boolean) {
   for (let i = rows.length - 1; i >= 0; i--) {
      if (matches(rows[i]!)) rows.splice(i, 1);
   }
}

type Upload = Omit<Attachment, "id" | "storageKey" | "uploadedAt">;

function attachment(file: Upload): Attachment {
   if (!Number.isSafeInteger(file.sizeBytes) || file.sizeBytes < 1 || file.sizeBytes > 20 * 1024 * 1024) {
      throw new Error("Attachment size must be between 1 byte and 20 MiB.");
   }
   const id = crypto.randomUUID();
   return { ...file, id, storageKey: `uploads/${id}`, uploadedAt: new Date().toISOString() };
}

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
