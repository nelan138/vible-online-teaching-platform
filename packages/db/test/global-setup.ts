import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { ADMIN_URL, TEST_DB_NAME, TEST_URL } from "./helpers";

// Creates the throwaway test database if needed and applies the migrations.
export default async function setup() {
  const admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  const { rowCount } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [TEST_DB_NAME]);
  if (!rowCount) await admin.query(`CREATE DATABASE ${TEST_DB_NAME}`);
  await admin.end();

  const pool = new pg.Pool({ connectionString: TEST_URL });
  await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });
  await pool.end();
}
