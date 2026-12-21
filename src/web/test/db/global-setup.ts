import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { ADMIN_URL, TEST_DB_NAME, db, pool } from "./helpers";

// Creates the throwaway test database if needed and applies the migrations.
export default async function setup() {
  const admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  const { rowCount } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [TEST_DB_NAME]);
  if (!rowCount) await admin.query(`CREATE DATABASE ${TEST_DB_NAME}`);
  await admin.end();

  try {
    const { rows } = await pool.query("SELECT current_database() AS name");
    if (rows[0].name !== TEST_DB_NAME) throw new Error(`Expected ${TEST_DB_NAME}`);
    await migrate(db, { migrationsFolder: "./drizzle" });
  } finally {
    await pool.end();
  }
}
