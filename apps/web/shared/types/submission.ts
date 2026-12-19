export type Submission = {
   id: string;
   assignmentId: string;
   studentId: string;
   studentName: string;
   attachment: Attachment;
   submittedAt: string;
   score: number | null;
   feedback: string | null;
   gradedAt: string | null;
};
