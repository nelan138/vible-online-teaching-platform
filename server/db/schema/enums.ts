import { pgEnum } from "drizzle-orm/pg-core";
import { ENROLLMENT_STATUSES, USER_ROLES } from "../../../shared/auth";

export const roleEnum = pgEnum("role", USER_ROLES);
export const enrollmentStatusEnum = pgEnum("enrollment_status", ENROLLMENT_STATUSES);
