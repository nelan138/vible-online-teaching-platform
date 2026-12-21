export type DiscussionPost = {
   id: string;
   courseId: string;
   userId: string;
   userName: string;
   parentPostId: string | null;
   body: string;
   isAnnouncement: boolean;
   postedAt: string;
};
