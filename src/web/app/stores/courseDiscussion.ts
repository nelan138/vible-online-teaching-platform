import { beginLoad } from "../utils/latestLoad";
type NewPost = { courseId: string; parentPostId: string | null; body: string; isAnnouncement?: boolean };

const useCourseDiscussionStore = defineStore("course-discussion", {
   state: () => ({ courseId: null as string | null, posts: [] as DiscussionPost[] }),
   actions: {
      async load(courseId: string) {
         const current = beginLoad(this);
         this.posts = [];
         this.courseId = courseId;
         const rows = await useApi()<DiscussionPost[]>(`/api/courses/${courseId}/posts`);
         if (current()) this.posts = rows;
      },

      async add({ courseId, ...params }: NewPost) {
         const post = await useApi()<DiscussionPost>(`/api/courses/${courseId}/posts`, { method: "POST", body: params });
         if (this.courseId === courseId) this.posts.push(post);
         return post;
      },

      async delete(id: string) {
         const post = this.posts.find(row => row.id === id);
         if (!post) throw new Error("This post is not loaded.");
         await useApi()(`/api/courses/${post.courseId}/posts/${id}`, { method: "DELETE" });
         this.posts = this.posts.filter(row => row.id !== id);
      },
   },
});

export { useCourseDiscussionStore };
