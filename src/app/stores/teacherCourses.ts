import { assignments } from "~/data/temp/assignments";
import { contents } from "~/data/temp/contents";
import { courses } from "~/data/temp/courses";
import { discussionPosts } from "~/data/temp/discussionPosts";
import { enrollments } from "~/data/temp/enrollments";
import { submissions } from "~/data/temp/submissions";
import { users } from "~/data/temp/user";

function byId<T extends { id: string }>(rows: T[], id: string): T {
   const row = rows.find(item => item.id === id);
   if (!row) throw new Error(`Record not found: ${id}`);
   return row;
}

function replace<T extends { id: string }>(rows: T[], row: T) {
   const index = rows.findIndex(item => item.id === row.id);
   if (index !== -1) rows[index] = row;
}

function removeWhere<T>(rows: T[], matches: (row: T) => boolean) {
   for (let i = rows.length - 1; i >= 0; i--) {
      if (matches(rows[i]!)) rows.splice(i, 1);
   }
}

type NewCourse = Omit<Course, "id" | "teacherName" | "inviteCode">;

const useTeacherCoursesStore = defineStore("teacher-courses", {
   state: () => ({ teacherId: null as string | null, courses: [] as Course[] }),
   actions: {
      async load(teacherId: string) {
         this.teacherId = teacherId;
         this.courses = courses.filter(course => course.teacherId === teacherId);
      },

      async add(params: NewCourse) {
         const teacher = byId(users, params.teacherId);
         if (teacher.role !== "teacher") throw new Error("A course requires a teacher.");
         if (!params.name.trim()) throw new Error("A course name is required.");
         const course = { ...params, id: crypto.randomUUID(), inviteCode: crypto.randomUUID(), teacherName: teacher.name };
         courses.push(course);
         if (this.teacherId === course.teacherId) this.courses.push(course);
         return course;
      },

      async update(id: string, params: Partial<Omit<NewCourse, "teacherId">>) {
         const course = { ...byId(courses, id), ...params };
         if (!course.name.trim()) throw new Error("A course name is required.");
         replace(courses, course);
         for (const row of enrollments.filter(row => row.courseId === id)) {
            row.courseName = course.name;
            row.description = course.description;
         }
         for (const row of [...contents, ...assignments]) {
            if (row.courseId === id) row.courseName = course.name;
         }
         replace(this.courses, course);
         return course;
      },

      async delete(id: string) {
         byId(courses, id);
         const assignmentIds = new Set(assignments.filter(row => row.courseId === id).map(row => row.id));
         removeWhere(submissions, row => assignmentIds.has(row.assignmentId));
         removeWhere(assignments, row => row.courseId === id);
         removeWhere(contents, row => row.courseId === id);
         removeWhere(discussionPosts, row => row.courseId === id);
         removeWhere(enrollments, row => row.courseId === id);
         removeWhere(courses, row => row.id === id);
         this.courses = this.courses.filter(row => row.id !== id);
      },
   },
});

export { useTeacherCoursesStore };
