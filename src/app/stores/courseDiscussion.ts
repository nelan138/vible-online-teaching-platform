import { courses } from "~/data/temp/courses";
import { discussionPosts } from "~/data/temp/discussionPosts";
import { users } from "~/data/temp/user";
import { enrollments } from "~/data/temp/enrollments";

function byId<T extends { id: string }>(rows: T[], id: string): T {
   const row = rows.find(item => item.id === id);
   if (!row) throw new Error(`Record not found: ${id}`);
   return row;
}

function removeWhere<T>(rows: T[], matches: (row: T) => boolean) {
   for (let i = rows.length - 1; i >= 0; i--) {
      if (matches(rows[i]!)) rows.splice(i, 1);
   }
}

function isApproved(courseId: string, studentId: string) {
   return enrollments.some(row =>
      row.courseId === courseId && row.studentId === studentId && row.status === "approved",
   );
}

type NewPost = Omit<DiscussionPost, "id" | "userName" | "postedAt">;

const useCourseDiscussionStore = defineStore("course-discussion", {
   state: () => ({ courseId: null as string | null, posts: [] as DiscussionPost[] }),
   actions: {
      async load(courseId: string) {
         this.courseId = courseId;
         this.posts = discussionPosts.filter(row => row.courseId === courseId);
      },

      async add(params: NewPost) {
         const course = byId(courses, params.courseId);
         const user = byId(users, params.userId);
         if (course.teacherId !== user.id && !isApproved(course.id, user.id)) {
            throw new Error("Only the teacher or an approved student can post.");
         }
         if (params.parentPostId !== null && byId(discussionPosts, params.parentPostId).courseId !== course.id) {
            throw new Error("Replies must reference a post in the same course.");
         }
         const post = { ...params, id: crypto.randomUUID(), userName: user.name, postedAt: new Date().toISOString() };
         discussionPosts.push(post);
         if (this.courseId === course.id) this.posts.push(post);
         return post;
      },

      async delete(id: string) {
         byId(discussionPosts, id);
         if (discussionPosts.some(row => row.parentPostId === id)) throw new Error("This post still has replies.");
         removeWhere(discussionPosts, row => row.id === id);
         this.posts = this.posts.filter(row => row.id !== id);
      },
   },
});

export { useCourseDiscussionStore };
