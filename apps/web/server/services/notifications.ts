import { and, desc, eq, notifications, type Db } from "@vible/db";
import type { SessionUser } from "@vible/shared";
import { assertSessionCurrent } from "./access";
import { notFound } from "../utils/errors";

export interface NotificationDto {
  id: string;
  recipientId: string;
  courseId: string | null;
  type: string;
  title: string;
  body: string;
  sentAt: string;
}

const TITLES: Record<string, string> = {
  announcement: "New announcement",
  enrollment_approved: "Enrollment approved",
  enrollment_rejected: "Enrollment rejected",
  submission_graded: "Submission graded",
};

export async function listNotifications(db: Db, user: SessionUser): Promise<NotificationDto[]> {
  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, user.id))
    .orderBy(desc(notifications.createdAt));
  return rows.map((n) => ({
    id: n.id,
    recipientId: n.userId,
    courseId: n.courseId,
    type: n.type,
    title: TITLES[n.type] ?? "Notification",
    body: n.body,
    sentAt: n.createdAt.toISOString(),
  }));
}

/** Only the recipient can dismiss a notification. */
export async function deleteNotification(db: Db, user: SessionUser, id: string): Promise<void> {
  await assertSessionCurrent(db, user);
  const removed = await db
    .delete(notifications)
    .where(and(eq(notifications.id, id), eq(notifications.userId, user.id)))
    .returning({ id: notifications.id });
  if (removed.length === 0) throw notFound("Notification");
}
