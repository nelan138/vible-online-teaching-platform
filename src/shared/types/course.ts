export type Course = {
   id: string; // uuid
   name: string;
   description: string;
   inviteCode?: string;
   teacherId: string;
   teacherName: string;
};
