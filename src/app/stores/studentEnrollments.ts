import { courses } from "~/data/temp/courses";
import { enrollments } from "~/data/temp/enrollments";
import { users } from "~/data/temp/user";

function byId<T extends { id: string }>(rows: T[], id: string): T {
   const row = rows.find(item => item.id === id);
   if (!row) throw new Error(`Record not found: ${id}`);
   return row;
}

const useStudentEnrollmentsStore = defineStore("student-enrollments", {
   state: () => ({ studentId: null as string | null, enrollments: [] as Enrollment[] }),
   actions: {
      async load(studentId: string) {
         this.studentId = studentId;
         this.enrollments = enrollments.filter(row => row.studentId === studentId);
      },

      async add(studentId: string, inviteCode: string) {
         const student = byId(users, studentId);
         if (student.role !== "student") throw new Error("Only students can request enrollment.");
         const course = courses.find(row => row.inviteCode === inviteCode);
         if (!course) throw new Error("Unknown invite code.");
         if (enrollments.some(row => row.courseId === course.id && row.studentId === studentId)) {
            throw new Error("An enrollment already exists for this course and student.");
         }
         const enrollment: Enrollment = {
            courseId: course.id, courseName: course.name, description: course.description,
            teacherId: course.teacherId, teacherName: course.teacherName,
            studentId, studentName: student.name, studentEmail: student.email,
            status: "pending", enrolledAt: null,
         };
         enrollments.push(enrollment);
         if (this.studentId === studentId) this.enrollments.push(enrollment);
         return enrollment;
      },
   },
});

export { useStudentEnrollmentsStore };
