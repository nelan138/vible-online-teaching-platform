export type Notification = {
   id: string;
   recipientId: string;
   courseId: string | null;
   type: string;
   title: string;
   body: string;
   sentAt: string;
};
