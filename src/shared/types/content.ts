import type { Attachment } from "./attachment";

export type Content = {
   id: string; // uuid
   courseId: string; // uuid
   courseName: string;

   name: string;
   description: string;
   files: Attachment[];
};
