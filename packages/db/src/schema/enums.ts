import { pgEnum } from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["student", "teacher"]);

export const enrollmentStatusEnum = pgEnum("enrollment_status", [
  "pending",
  "approved",
  "rejected",
]);
