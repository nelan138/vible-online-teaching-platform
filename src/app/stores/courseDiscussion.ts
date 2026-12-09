import { byId, fixtures, isApproved } from "./internal/fixtures";

type NewPost = Omit<DiscussionPost, "id" | "userName" | "postedAt">;

const useCourseDiscussionStore = defineStore("course-discussion", {
   state: () => ({ courseId: null as string | null, posts: [] as DiscussionPost[] }),
   actions: {
      async load(courseId: string) {
         this.courseId = courseId;
         this.posts = fixtures().discussionPosts.filter(row => row.courseId === courseId);
      },

      async add(params: NewPost) {
         const db = fixtures();
         const course = byId(db.courses, params.courseId);
         const user = byId(db.users, params.userId);
         if (course.teacherId !== user.id && !isApproved(course.id, user.id)) {
            throw new Error("Only the teacher or an approved student can post.");
         }
         if (params.parentPostId !== null && byId(db.discussionPosts, params.parentPostId).courseId !== course.id) {
            throw new Error("Replies must reference a post in the same course.");
         }
         const post = { ...params, id: crypto.randomUUID(), userName: user.name, postedAt: new Date().toISOString() };
         db.discussionPosts.push(post);
         if (this.courseId === course.id) this.posts.push(post);
         return post;
      },

      async delete(id: string) {
         const db = fixtures();
         byId(db.discussionPosts, id);
         if (db.discussionPosts.some(row => row.parentPostId === id)) throw new Error("This post still has replies.");
         db.discussionPosts = db.discussionPosts.filter(row => row.id !== id);
         this.posts = this.posts.filter(row => row.id !== id);
      },
   },
});

export { useCourseDiscussionStore };
