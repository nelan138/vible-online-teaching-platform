import { and, asc, eq, gt, inArray, lt, notExists, sql } from "drizzle-orm";
import type { Db } from "../../server/db/client";
import {
  assignmentAttachments,
  attachments,
  contentAttachments,
  submissions,
} from "../../server/db/schema";
import type { AttachmentRef, StorePort } from "./reconcile";

export function createStore(db: Db): StorePort {
  const one = sql`1`;
  const unreferenced = and(
    notExists(
      db
        .select({ one })
        .from(contentAttachments)
        .where(eq(contentAttachments.attachmentId, attachments.id)),
    ),
    notExists(
      db
        .select({ one })
        .from(assignmentAttachments)
        .where(eq(assignmentAttachments.attachmentId, attachments.id)),
    ),
    notExists(
      db
        .select({ one })
        .from(submissions)
        .where(eq(submissions.attachmentId, attachments.id)),
    ),
  );
  const ref = { id: attachments.id, storageKey: attachments.storageKey };

  return {
    async existingKeys(keys) {
      if (keys.length === 0) return new Set();
      const rows = await db
        .select({ storageKey: attachments.storageKey })
        .from(attachments)
        .where(inArray(attachments.storageKey, keys));
      return new Set(rows.map((r) => r.storageKey));
    },

    unreferencedAttachments(olderThan, limit) {
      return db
        .select(ref)
        .from(attachments)
        .where(and(lt(attachments.createdAt, olderThan), unreferenced))
        .limit(limit);
    },

    async deleteUnreferenced(ids): Promise<AttachmentRef[]> {
      if (ids.length === 0) return [];
      return db
        .delete(attachments)
        .where(and(inArray(attachments.id, ids), unreferenced))
        .returning(ref);
    },

    attachmentsPage(olderThan, afterId, limit) {
      return db
        .select(ref)
        .from(attachments)
        .where(
          and(
            lt(attachments.createdAt, olderThan),
            afterId ? gt(attachments.id, afterId) : undefined,
          ),
        )
        .orderBy(asc(attachments.id))
        .limit(limit);
    },
  };
}
