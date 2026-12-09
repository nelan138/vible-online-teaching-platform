import { byId, fixtures, replace } from "./internal/fixtures";

type NewCourse = Omit<Course, "id" | "teacherName" | "inviteCode">;

const useTeacherCoursesStore = defineStore("teacher-courses", {
   state: () => ({ teacherId: null as string | null, courses: [] as Course[] }),
   actions: {
      async load(teacherId: string) {
         this.teacherId = teacherId;
         this.courses = fixtures().courses.filter(course => course.teacherId === teacherId);
      },

      async add(params: NewCourse) {
         const db = fixtures();
         const teacher = byId(db.users, params.teacherId);
         if (teacher.role !== "teacher") throw new Error("A course requires a teacher.");
         if (!params.name.trim()) throw new Error("A course name is required.");
         const course = { ...params, id: crypto.randomUUID(), inviteCode: crypto.randomUUID(), teacherName: teacher.name };
         db.courses.push(course);
         if (this.teacherId === course.teacherId) this.courses.push(course);
         return course;
      },

      async update(id: string, params: Partial<Omit<NewCourse, "teacherId">>) {
         const db = fixtures();
         const course = { ...byId(db.courses, id), ...params };
         if (!course.name.trim()) throw new Error("A course name is required.");
         db.courses = replace(db.courses, course);
         // The fixture rows contain joined course fields, just like query results.
         db.enrollments = db.enrollments.map(row => row.courseId === id
            ? { ...row, courseName: course.name, description: course.description } : row);
         db.contents = db.contents.map(row => row.courseId === id ? { ...row, courseName: course.name } : row);
         db.assignments = db.assignments.map(row => row.courseId === id ? { ...row, courseName: course.name } : row);
         this.courses = replace(this.courses, course);
         return course;
      },

      async delete(id: string) {
         const db = fixtures();
         byId(db.courses, id);
         const assignmentIds = new Set(db.assignments.filter(row => row.courseId === id).map(row => row.id));
         db.submissions = db.submissions.filter(row => !assignmentIds.has(row.assignmentId));
         db.assignments = db.assignments.filter(row => row.courseId !== id);
         db.contents = db.contents.filter(row => row.courseId !== id);
         db.discussionPosts = db.discussionPosts.filter(row => row.courseId !== id);
         db.enrollments = db.enrollments.filter(row => row.courseId !== id);
         db.courses = db.courses.filter(row => row.id !== id);
         this.courses = this.courses.filter(row => row.id !== id);
      },
   },
});

export { useTeacherCoursesStore };
