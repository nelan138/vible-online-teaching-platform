import { assignments } from "~/data/temp/assignments";
import { contents } from "~/data/temp/contents";
import { courses } from "~/data/temp/courses";
import { discussionPosts } from "~/data/temp/discussionPosts";
import { enrollments } from "~/data/temp/enrollments";
import { submissions } from "~/data/temp/submissions";
import { users } from "~/data/temp/user";
import { byId, removeWhere, replace } from "./internal/helpers";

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
