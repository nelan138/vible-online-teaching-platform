import { assignments } from "~/data/temp/assignments";
import { courses } from "~/data/temp/courses";
import { submissions } from "~/data/temp/submissions";
import { attachment, removeWhere, byId, replace, type Upload } from "./internal/helpers";

type NewAssignment = Omit<Assignment, "id" | "courseName" | "createdAt" | "files"> & { files: Upload[] };
type AssignmentChanges = Partial<Omit<NewAssignment, "courseId" | "files">>;

function checkDueDate(dueDate: string) {
   if (!Number.isFinite(Date.parse(dueDate))) throw new Error("A valid due date is required.");
}

const useCourseAssignmentsStore = defineStore("course-assignments", {
   state: () => ({ courseId: null as string | null, assignments: [] as Assignment[] }),
   actions: {
      async load(courseId: string) {
         this.courseId = courseId;
         this.assignments = assignments.filter(row => row.courseId === courseId);
      },

      async add(params: NewAssignment) {
         const course = byId(courses, params.courseId);
         checkDueDate(params.dueDate);
         const assignment: Assignment = {
            ...params, id: crypto.randomUUID(), courseName: course.name,
            createdAt: new Date().toISOString(), files: params.files.map(attachment),
         };
         assignments.push(assignment);
         if (this.courseId === course.id) this.assignments.push(assignment);
         return assignment;
      },

      async update(id: string, params: AssignmentChanges) {
         const assignment = { ...byId(assignments, id), ...params };
         checkDueDate(assignment.dueDate);
         replace(assignments, assignment);
         replace(this.assignments, assignment);
         return assignment;
      },

      async delete(id: string) {
         byId(assignments, id);
         removeWhere(submissions, row => row.assignmentId === id);
         removeWhere(assignments, row => row.id === id);
         this.assignments = this.assignments.filter(row => row.id !== id);
      },
   },
});

export { useCourseAssignmentsStore };
