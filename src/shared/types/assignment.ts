export type Assignment = {
   id: string;
   courseId: string;
   courseName: string;
   name: string;
   description: string;
   createdAt: string;
   dueDate: string;
   allowLate: boolean;
   files: Attachment[];
};
