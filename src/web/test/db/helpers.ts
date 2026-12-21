import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "../../server/db/schema";

export const TEST_DB_NAME = "vible_test";
export const ADMIN_URL =
  process.env.TEST_ADMIN_URL ?? "postgres://postgres:postgres@localhost:5432/postgres";
export const TEST_URL =
  process.env.TEST_DIRECT_DATABASE_URL ??
  process.env.TEST_DATABASE_URL ??
  `postgres://postgres:postgres@localhost:5432/${TEST_DB_NAME}`;

if (new URL(TEST_URL).pathname !== `/${TEST_DB_NAME}`) {
  throw new Error(`Database tests truncate tables. Use a disposable ${TEST_DB_NAME} database.`);
}

export const pool = new pg.Pool({ connectionString: TEST_URL });
export const db = drizzle(pool, { schema });

export async function truncateAll() {
  await db.execute(sql`
    TRUNCATE users, refresh_tokens, courses, enrollments, attachments,
      contents, content_attachments, assignments, assignment_attachments,
      submissions, discussion_posts, notifications CASCADE`);
}

/** Postgres SQLSTATE of a rejected promise, whether or not drizzle wrapped it. */
export async function pgCode(p: Promise<unknown>): Promise<string | undefined> {
  try {
    await p;
  } catch (e) {
    const err = e as { code?: string; cause?: { code?: string } };
    return err.code ?? err.cause?.code;
  }
  return undefined;
}

export const UNIQUE_VIOLATION = "23505";
export const CHECK_VIOLATION = "23514";

export const hash = "test-hash";
