import { assignments } from "./assignments";
import { enrollments } from "./enrollments";
import { teacher } from "./user";

export const submissions: Submission[] = assignments.flatMap(assignment => {
   const roster = enrollments.filter(enrollment =>
      enrollment.courseId === assignment.courseId &&
      enrollment.teacherId === teacher.id && enrollment.status === "approved",
   );
   return roster.map((student, index) => {
      const id = assignment.id + "-" + student.studentId;
      const late = assignment.allowLate && index % 2 === 1;
      const hour = 60 * 60 * 1000;
      const submitted = Date.parse(assignment.dueDate) + (late ? 2 : -3) * hour;
      const submittedAt = new Date(submitted).toISOString();
      const graded = index % 3 !== 0;
      return {
         id,
         assignmentId: assignment.id,
         studentId: student.studentId,
         studentName: student.studentName,
         submittedAt,
         attachment: {
            id: id + "-work",
            storageKey: `submissions/${id}/work.pdf`,
            name: student.studentName + " - " + assignment.name + ".pdf",
            uploadedAt: submittedAt,
            mimeType: "application/pdf",
            sizeBytes: 53820 + index * 280,
         },
         score: graded ? 85 + index : null,
         feedback: graded ? "Your explanation clearly describes the steps you took." : null,
         gradedAt: graded ? new Date(submitted + 24 * hour).toISOString() : null,
      };
   });
});
