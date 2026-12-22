import type { EnrollmentStatus } from "../auth";

export type CourseParticipant = Pick<Enrollment, "studentId" | "studentName">;

export type Enrollment = {
   studentId: string; // uuid
   studentName: string;
   studentEmail: string;

   courseId: string; // uuid
   courseName: string;
   description: string;

   teacherId: string;
   teacherName: string;

   status: EnrollmentStatus;
   /** Approval time when recorded, otherwise null. */
   enrolledAt: string | null;
};
