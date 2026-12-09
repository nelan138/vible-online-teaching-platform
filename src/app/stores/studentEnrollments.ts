import { byId, fixtures } from "./internal/fixtures";

const useStudentEnrollmentsStore = defineStore("student-enrollments", {
   state: () => ({ studentId: null as string | null, enrollments: [] as Enrollment[] }),
   actions: {
      async load(studentId: string) {
         this.studentId = studentId;
         this.enrollments = fixtures().enrollments.filter(row => row.studentId === studentId);
      },

      async add(studentId: string, inviteCode: string) {
         const db = fixtures();
         const student = byId(db.users, studentId);
         if (student.role !== "student") throw new Error("Only students can request enrollment.");
         const course = db.courses.find(row => row.inviteCode === inviteCode);
         if (!course) throw new Error("Unknown invite code.");
         if (db.enrollments.some(row => row.courseId === course.id && row.studentId === studentId)) {
            throw new Error("An enrollment already exists for this course and student.");
         }
         const enrollment: Enrollment = {
            courseId: course.id, courseName: course.name, description: course.description,
            teacherId: course.teacherId, teacherName: course.teacherName,
            studentId, studentName: student.name, studentEmail: student.email,
            status: "pending", enrolledAt: null,
         };
         db.enrollments.push(enrollment);
         if (this.studentId === studentId) this.enrollments.push(enrollment);
         return enrollment;
      },
   },
});

export { useStudentEnrollmentsStore };
