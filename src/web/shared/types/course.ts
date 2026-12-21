export type Course = {
   id: string; // uuid
   name: string;
   description: string;
   /** Only included for the course owner. */
   inviteCode?: string;
   teacherId: string;
   teacherName: string;
};
