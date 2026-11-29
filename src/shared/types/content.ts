import type { File } from "./file";

export type Content = {
   id: string; // uuid
   courseId: string; // uuid
   courseName: string;

   name: string;
   description: string;
   files: File[];
};
