export type Enrollment = {
   studentId: string; // uuid
   studentName: string;
   studentEmail: string;

   courseId: string; // uuid
   courseName: string;
   description: string;

   teacherId: string;
   teacherName: string;

} & (
   | { status: "approved"; enrolledAt: string }
   | { status: "pending" | "rejected"; enrolledAt: null }
);
