import { attachment, byId, fixtures, replace, type Upload } from "./internal/fixtures";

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
         this.assignments = fixtures().assignments.filter(row => row.courseId === courseId);
      },

      async add(params: NewAssignment) {
         const db = fixtures();
         const course = byId(db.courses, params.courseId);
         checkDueDate(params.dueDate);
         const assignment: Assignment = {
            ...params, id: crypto.randomUUID(), courseName: course.name,
            createdAt: new Date().toISOString(), files: params.files.map(attachment),
         };
         db.assignments.push(assignment);
         if (this.courseId === course.id) this.assignments.push(assignment);
         return assignment;
      },

      async update(id: string, params: AssignmentChanges) {
         const db = fixtures();
         const assignment = { ...byId(db.assignments, id), ...params };
         checkDueDate(assignment.dueDate);
         db.assignments = replace(db.assignments, assignment);
         this.assignments = replace(this.assignments, assignment);
         return assignment;
      },

      async delete(id: string) {
         const db = fixtures();
         byId(db.assignments, id);
         db.submissions = db.submissions.filter(row => row.assignmentId !== id);
         db.assignments = db.assignments.filter(row => row.id !== id);
         this.assignments = this.assignments.filter(row => row.id !== id);
      },
   },
});

export { useCourseAssignmentsStore };
