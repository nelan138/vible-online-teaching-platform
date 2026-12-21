import type { Attachment } from "./attachment";

export type Submission = {
   id: string;
   assignmentId: string;
   studentId: string;
   studentName: string;
   attachment: Attachment;
   submittedAt: string;
   /** Set once, when the student submits (FR-05C); a later deadline change does not rewrite it. */
   isLate: boolean;
   score: number | null;
   feedback: string | null;
   gradedAt: string | null;
};
