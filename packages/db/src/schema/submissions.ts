import {
  index,
  pgTable,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { assignments } from "./content";
import { attachments } from "./storage";
import { users } from "./users";

/**
 * BR-09: one row per student per assignment. Withdrawing hard-deletes the
 * row (and, in the service layer, its attachment + R2 object).
 */
export const submissions = pgTable(
  "submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => assignments.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    attachmentId: uuid("attachment_id")
      .notNull()
      .references(() => attachments.id),
    submittedAt: timestamp("submitted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique("submissions_assignment_student_unique").on(
      t.assignmentId,
      t.studentId,
    ),
    index("submissions_student_id_idx").on(t.studentId),
    index("submissions_attachment_id_idx").on(t.attachmentId),
  ],
);
