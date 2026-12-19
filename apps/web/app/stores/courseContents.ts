type NewContent = { courseId: string; name: string; description: string; files: File[] };
type ContentChanges = Partial<Pick<Content, "name" | "description">> & { files?: File[] };

/** ADR-004: each file is its own raw-body PUT; the material then references the ids. */
async function uploadAll(courseId: string, files: File[]) {
   const ids: string[] = [];
   for (const file of files) {
      ids.push((await uploadFile<Attachment>(`/api/courses/${courseId}/attachments`, file)).id);
   }
   return ids;
}

const useCourseContentsStore = defineStore("course-contents", {
   state: () => ({ courseId: null as string | null, contents: [] as Content[] }),
   actions: {
      async load(courseId: string) {
         this.courseId = courseId;
         this.contents = await useApi()<Content[]>(`/api/courses/${courseId}/contents`);
      },

      async add(params: NewContent) {
         const attachmentIds = await uploadAll(params.courseId, params.files);
         const content = await useApi()<Content>(`/api/courses/${params.courseId}/contents`, {
            method: "POST",
            body: { name: params.name, description: params.description, attachmentIds },
         });
         if (this.courseId === params.courseId) this.contents.push(content);
         return content;
      },

      async update(id: string, { files, ...changes }: ContentChanges) {
         const courseId = this.courseIdOf(id);
         const attachmentIds = files?.length ? await uploadAll(courseId, files) : undefined;
         const content = await useApi()<Content>(`/api/courses/${courseId}/contents/${id}`, {
            method: "PATCH",
            body: { ...changes, ...(attachmentIds && { attachmentIds }) },
         });
         this.replace(content);
         return content;
      },

      async removeAttachments(id: string, fileIds: string[]) {
         const courseId = this.courseIdOf(id);
         for (const fileId of fileIds) {
            await useApi()(`/api/courses/${courseId}/contents/${id}/attachments/${fileId}`, { method: "DELETE" });
         }
         await this.load(courseId);
      },

      async delete(id: string) {
         await useApi()(`/api/courses/${this.courseIdOf(id)}/contents/${id}`, { method: "DELETE" });
         this.contents = this.contents.filter(row => row.id !== id);
      },

      courseIdOf(id: string) {
         const content = this.contents.find(row => row.id === id);
         if (!content) throw new Error("This material is not loaded.");
         return content.courseId;
      },

      replace(content: Content) {
         const index = this.contents.findIndex(row => row.id === content.id);
         if (index !== -1) this.contents[index] = content;
      },
   },
});

export { useCourseContentsStore };
