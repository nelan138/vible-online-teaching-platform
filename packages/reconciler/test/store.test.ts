import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import pg from "pg";
import { createDb } from "@vible/db";
import { createStore } from "../src/store";

/**
 * Runs the real SQL against the disposable `vible_test` database. Needs the
 * docker compose stack (postgres + the neon http proxy) and a migrated
 * `vible_test`, which `pnpm --filter @vible/db test` creates. Skipped unless
 * TEST_DATABASE_URL (proxy host) and TEST_DIRECT_DATABASE_URL (plain TCP) are set.
 * Run it on its own: it truncates `vible_test`, which the @vible/db tests also use.
 */
const url = process.env.TEST_DATABASE_URL;
const direct = process.env.TEST_DIRECT_DATABASE_URL;

describe.skipIf(!url || !direct)("postgres store", () => {
  const client = new pg.Client({ connectionString: direct });
  let store: ReturnType<typeof createStore>;
  const old = new Date("2026-01-01T00:00:00Z");
  const cutoff = new Date("2026-01-05T00:00:00Z");
  let userId: string;

  async function attachment(key: string, createdAt = old) {
    const { rows } = await client.query(
      `insert into attachments (uploader_id, storage_key, file_name, mime_type, size_bytes, created_at)
       values ($1, $2, 'f.pdf', 'application/pdf', 10, $3) returning id`,
      [userId, key, createdAt],
    );
    return rows[0].id as string;
  }

  beforeAll(async () => {
    store = createStore(createDb(url!));
    await client.connect();
  });

  beforeEach(async () => {
    await client.query("truncate users cascade");
    const { rows } = await client.query(
      `insert into users (email, password_hash, name, role)
       values ('t@example.com', 'x', 'T', 'teacher') returning id`,
    );
    userId = rows[0].id;
  });

  afterAll(async () => {
    await client.end();
  });

  it("finds only old, unreferenced attachments", async () => {
    const free = await attachment("k/free");
    await attachment("k/young", new Date("2026-01-09T00:00:00Z"));
    const used = await attachment("k/used");
    const { rows: c } = await client.query(
      `insert into courses (teacher_id, title, invite_code) values ($1, 'C', 'INV1') returning id`,
      [userId],
    );
    const { rows: ct } = await client.query(
      `insert into contents (course_id, title) values ($1, 'M') returning id`,
      [c[0].id],
    );
    await client.query(
      `insert into content_attachments (content_id, attachment_id) values ($1, $2)`,
      [ct[0].id, used],
    );
    const found = await store.unreferencedAttachments(cutoff, 10);
    expect(found).toEqual([{ id: free, storageKey: "k/free" }]);
  });

  it("deleteUnreferenced skips rows that are referenced", async () => {
    const free = await attachment("k/free");
    const deleted = await store.deleteUnreferenced([free]);
    expect(deleted).toEqual([{ id: free, storageKey: "k/free" }]);
    expect(await store.deleteUnreferenced([free])).toEqual([]);
  });

  it("existingKeys and keyset paging", async () => {
    const ids = [await attachment("k/1"), await attachment("k/2"), await attachment("k/3")];
    expect(await store.existingKeys(["k/1", "k/nope"])).toEqual(new Set(["k/1"]));
    expect(await store.existingKeys([])).toEqual(new Set());
    const first = await store.attachmentsPage(cutoff, undefined, 2);
    const second = await store.attachmentsPage(cutoff, first[1]!.id, 2);
    expect([...first, ...second].map((r) => r.id).sort()).toEqual([...ids].sort());
    expect(second).toHaveLength(1);
  });
});
