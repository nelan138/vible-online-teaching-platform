type NewAssignment = {
   courseId: string; name: string; description: string; dueDate: string; allowLate: boolean; files: File[];
};
type AssignmentChanges = Partial<Pick<Assignment, "name" | "description" | "dueDate" | "allowLate">> & { files?: File[] };

async function uploadAll(courseId: string, files: File[]) {
   const ids: string[] = [];
   for (const file of files) {
      ids.push((await uploadFile<Attachment>(`/api/courses/${courseId}/attachments`, file)).id);
   }
   return ids;
}

/** The API wants an ISO 8601 string with an offset (`Z` counts). */
function isoDate(value: string) {
   const time = Date.parse(value);
   if (!Number.isFinite(time)) throw new Error("A valid due date is required.");
   return new Date(time).toISOString();
}

const useCourseAssignmentsStore = defineStore("course-assignments", {
   state: () => ({ courseId: null as string | null, assignments: [] as Assignment[] }),
   actions: {
      async load(courseId: string) {
         this.courseId = courseId;
         this.assignments = await useApi()<Assignment[]>(`/api/courses/${courseId}/assignments`);
      },

      async add({ courseId, files, ...params }: NewAssignment) {
         const dueDate = isoDate(params.dueDate);
         const attachmentIds = await uploadAll(courseId, files);
         const assignment = await useApi()<Assignment>(`/api/courses/${courseId}/assignments`, {
            method: "POST",
            body: { ...params, dueDate, attachmentIds },
         });
         if (this.courseId === courseId) this.assignments.push(assignment);
         return assignment;
      },

      async update(id: string, { files, ...changes }: AssignmentChanges) {
         const courseId = this.courseIdOf(id);
         const attachmentIds = files?.length ? await uploadAll(courseId, files) : undefined;
         const assignment = await useApi()<Assignment>(`/api/courses/${courseId}/assignments/${id}`, {
            method: "PATCH",
            body: {
               ...changes,
               ...(changes.dueDate !== undefined && { dueDate: isoDate(changes.dueDate) }),
               ...(attachmentIds && { attachmentIds }),
            },
         });
         const index = this.assignments.findIndex(row => row.id === id);
         if (index !== -1) this.assignments[index] = assignment;
         return assignment;
      },

      async removeAttachments(id: string, fileIds: string[]) {
         const courseId = this.courseIdOf(id);
         for (const fileId of fileIds) {
            await useApi()(`/api/courses/${courseId}/assignments/${id}/attachments/${fileId}`, { method: "DELETE" });
         }
         await this.load(courseId);
      },

      async delete(id: string) {
         await useApi()(`/api/courses/${this.courseIdOf(id)}/assignments/${id}`, { method: "DELETE" });
         this.assignments = this.assignments.filter(row => row.id !== id);
      },

      courseIdOf(id: string) {
         const assignment = this.assignments.find(row => row.id === id);
         if (!assignment) throw new Error("This assignment is not loaded.");
         return assignment.courseId;
      },
   },
});

export { useCourseAssignmentsStore };
