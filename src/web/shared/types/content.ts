import type { Attachment } from "./attachment";

export type Content = {
   id: string; // uuid
   courseId: string; // uuid
   courseName: string;

   type: "material";
   name: string;
   description: string;
   publishedAt: string;
   files: Attachment[];
};
