import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { assignments } from "./content.js";
import { attachments } from "./storage.js";
import { users } from "./users.js";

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
    /** FR-05C: fixed when the student submits, so a later deadline change does not rewrite it. */
    isLate: boolean("is_late").notNull().default(false),
    /** FR-06A / BR-08: grading is stored on the submission; withdrawing deletes it too. */
    score: numeric("score", { precision: 6, scale: 2 }),
    feedback: text("feedback"),
    gradedAt: timestamp("graded_at", { withTimezone: true }),
  },
  (t) => [
    check("submissions_score_non_negative", sql`${t.score} >= 0`),
    unique("submissions_assignment_student_unique").on(
      t.assignmentId,
      t.studentId,
    ),
    index("submissions_student_id_idx").on(t.studentId),
    index("submissions_attachment_id_idx").on(t.attachmentId),
  ],
);
