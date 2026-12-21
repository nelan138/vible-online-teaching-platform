import { and, asc, eq, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { discussionPosts, users } from "../db/schema";
import type { SessionUser } from "#shared/auth";
import type { DiscussionPost } from "#shared/types/discussionPost";
import type { CreatePostInput } from "#shared/schemas";
import { getCourseAccess, requireMember } from "./access";
import { apiError, conflict, forbidden, notFound } from "../utils/errors";

const postColumns = {
  id: discussionPosts.id,
  courseId: discussionPosts.courseId,
  userId: discussionPosts.authorId,
  userName: users.name,
  parentPostId: discussionPosts.parentId,
  body: discussionPosts.body,
  isAnnouncement: discussionPosts.isAnnouncement,
  postedAt: discussionPosts.createdAt,
};

const toDto = (r: Omit<DiscussionPost, "postedAt"> & { postedAt: Date }): DiscussionPost => ({
  ...r,
  postedAt: r.postedAt.toISOString(),
});

/** BR-04: owner and approved students only. */
export async function listPosts(db: Db, user: SessionUser, courseId: string): Promise<DiscussionPost[]> {
  requireMember(await getCourseAccess(db, user, courseId, { checkVersion: false }));
  const rows = await db
    .select(postColumns)
    .from(discussionPosts)
    .innerJoin(users, eq(users.id, discussionPosts.authorId))
    .where(eq(discussionPosts.courseId, courseId))
    .orderBy(asc(discussionPosts.createdAt));
  return rows.map(toDto);
}

/**
 * FR-07A / FR-07B / BR-08. The teacher and approved students post; only the
 * teacher posts announcements; a reply's parent must be in the same course.
 */
export async function createPost(
  db: Db,
  user: SessionUser,
  courseId: string,
  input: CreatePostInput,
): Promise<DiscussionPost> {
  const access = await getCourseAccess(db, user, courseId, { checkVersion: true });
  const course = requireMember(access);

  if (input.isAnnouncement) {
    if (access.relation !== "owner") throw forbidden("Only the course teacher can post announcements.");
    if (input.parentPostId) throw apiError(400, "INVALID_POST", "An announcement cannot be a reply.");
  }
  if (input.parentPostId) {
    const [parent] = await db
      .select({ courseId: discussionPosts.courseId })
      .from(discussionPosts)
      .where(eq(discussionPosts.id, input.parentPostId))
      .limit(1);
    // A parent in another course looks the same as a missing one.
    if (!parent || parent.courseId !== courseId) throw notFound("Parent post");
  }

  const [created] = await db
    .insert(discussionPosts)
    .values({
      courseId,
      authorId: user.id,
      parentId: input.parentPostId,
      body: input.body,
      isAnnouncement: input.isAnnouncement,
    })
    .returning({ id: discussionPosts.id });

  if (input.isAnnouncement) {
    // One notification per approved student, in one statement.
    await db.execute(sql`
      INSERT INTO notifications (user_id, course_id, type, body)
      SELECT student_id, ${courseId}, 'announcement', ${`New announcement in "${course.title}".`}
      FROM enrollments WHERE course_id = ${courseId} AND status = 'approved'`);
  }

  const [row] = await db
    .select(postColumns)
    .from(discussionPosts)
    .innerJoin(users, eq(users.id, discussionPosts.authorId))
    .where(eq(discussionPosts.id, created!.id))
    .limit(1);
  return toDto(row!);
}

/** The author or the course teacher may delete a post, and only while it has no replies. */
export async function deletePost(
  db: Db,
  user: SessionUser,
  courseId: string,
  postId: string,
): Promise<void> {
  const access = await getCourseAccess(db, user, courseId, { checkVersion: true });
  requireMember(access);

  const [post] = await db
    .select({ authorId: discussionPosts.authorId })
    .from(discussionPosts)
    .where(and(eq(discussionPosts.id, postId), eq(discussionPosts.courseId, courseId)))
    .limit(1);
  if (!post) throw notFound("Post");
  if (post.authorId !== user.id && access.relation !== "owner") {
    throw forbidden("You can only delete your own posts.");
  }

  // The reply check is part of the DELETE, so a reply that arrives in between
  // cannot be cascaded away.
  const deleted = await db
    .delete(discussionPosts)
    .where(
      and(
        eq(discussionPosts.id, postId),
        sql`NOT EXISTS (SELECT 1 FROM discussion_posts r WHERE r.parent_id = ${postId})`,
      ),
    )
    .returning({ id: discussionPosts.id });
  if (deleted.length === 0) throw conflict("HAS_REPLIES", "A post with replies cannot be deleted.");
}
