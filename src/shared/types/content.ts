export type Content = {
   id: string; // uuid
   courseId: string; // uuid
   courseName: string;

   type: string;
   name: string;
   description: string;
   publishedAt: string;
   files: Attachment[];
};
