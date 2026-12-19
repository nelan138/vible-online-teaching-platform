import { z } from "zod";
import { USER_ROLES } from "./auth.js";

/** bcrypt only reads the first 72 bytes, so longer passwords are rejected. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_BYTES = 72;

/** UTF-8 byte length (this package has no DOM/Node lib, so no TextEncoder). */
function utf8Length(s: string): number {
  let n = 0;
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
  }
  return n;
}

const trimmed = (max: number) => z.string().trim().min(1).max(max);
const uuid = z.string().uuid();

export const emailSchema = z.string().trim().toLowerCase().email().max(254);

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters.`)
  .refine((p) => utf8Length(p) <= PASSWORD_MAX_BYTES, {
    message: `Use at most ${PASSWORD_MAX_BYTES} bytes.`,
  });

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  role: z.enum(USER_ROLES),
  /** The registration form only collects email and password for now. */
  name: trimmed(100).optional(),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(1024),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const uuidSchema = uuid;
export const idParams = (name: string) => z.object({ [name]: uuid });

export const createCourseSchema = z.object({
  name: trimmed(200),
  description: z.string().trim().max(5000).default(""),
});
export type CreateCourseInput = z.infer<typeof createCourseSchema>;

export const updateCourseSchema = z
  .object({
    name: trimmed(200).optional(),
    description: z.string().trim().max(5000).optional(),
  })
  .refine((v) => v.name !== undefined || v.description !== undefined, {
    message: "Provide a name or a description.",
  });
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;

export const requestEnrollmentSchema = z.object({
  inviteCode: z.string().trim().min(1).max(64),
});

export const reviewEnrollmentSchema = z.object({
  status: z.enum(["approved", "rejected"]),
});

const attachmentIds = z.array(uuid).max(20);

export const createContentSchema = z.object({
  name: trimmed(200),
  description: z.string().trim().max(10000).default(""),
  attachmentIds: attachmentIds.default([]),
});
export type CreateContentInput = z.infer<typeof createContentSchema>;

export const updateContentSchema = z
  .object({
    name: trimmed(200).optional(),
    description: z.string().trim().max(10000).optional(),
    /** Files to attach in addition to the existing ones. */
    attachmentIds: attachmentIds.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Provide at least one field to change.",
  });

const isoDate = z
  .string()
  .datetime({ offset: true })
  .transform((s) => new Date(s));

export type UpdateContentInput = z.infer<typeof updateContentSchema>;

export const createAssignmentSchema = z.object({
  name: trimmed(200),
  description: z.string().trim().max(10000).default(""),
  dueDate: isoDate,
  allowLate: z.boolean().default(false),
  attachmentIds: attachmentIds.default([]),
});
export type CreateAssignmentInput = z.infer<typeof createAssignmentSchema>;

export const updateAssignmentSchema = z
  .object({
    name: trimmed(200).optional(),
    description: z.string().trim().max(10000).optional(),
    dueDate: isoDate.optional(),
    allowLate: z.boolean().optional(),
    attachmentIds: attachmentIds.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Provide at least one field to change.",
  });

export type UpdateAssignmentInput = z.infer<typeof updateAssignmentSchema>;

export const gradeSubmissionSchema = z.object({
  score: z.number().finite().min(0).max(9999.99),
  feedback: z.string().trim().max(10000).nullable().default(null),
});

export const createPostSchema = z.object({
  body: trimmed(10000),
  parentPostId: uuid.nullable().default(null),
  /** FR-07A: only the course teacher, and only on a top-level post. */
  isAnnouncement: z.boolean().default(false),
});
export type CreatePostInput = z.infer<typeof createPostSchema>;

export type GradeSubmissionInput = z.infer<typeof gradeSubmissionSchema>;
