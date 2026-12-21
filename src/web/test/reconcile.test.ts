import { describe, expect, it } from "vitest";
import {
  DAY_MS,
  reconcile,
  type AttachmentRef,
  type BucketPort,
  type StorePort,
} from "../workers/reconciler/reconcile";

const NOW = new Date("2026-01-10T03:00:00Z");
const old = new Date(NOW.getTime() - 2 * DAY_MS);
const fresh = new Date(NOW.getTime() - 60 * 60 * 1000);

function fakeBucket(objects: Record<string, Date>) {
  const map = new Map(Object.entries(objects));
  const deleted: string[] = [];
  const port: BucketPort = {
    async list(cursor, limit) {
      const keys = [...map.keys()].sort();
      const start = cursor ? keys.filter(key => key <= cursor).length : 0;
      const slice = keys.slice(start, start + limit);
      const last = slice[slice.length - 1];
      return {
        objects: slice.map((key) => ({ key, uploaded: map.get(key)! })),
        cursor: start + limit < keys.length ? last : undefined,
      };
    },
    async delete(keys) {
      for (const k of keys) {
        map.delete(k);
        deleted.push(k);
      }
    },
    async exists(key) {
      return map.has(key);
    },
  };
  return { port, map, deleted };
}

interface Row extends AttachmentRef {
  createdAt: Date;
  referenced: boolean;
}

function fakeStore(rows: Row[]) {
  const port: StorePort = {
    async existingKeys(keys) {
      return new Set(
        rows.filter((r) => keys.includes(r.storageKey)).map((r) => r.storageKey),
      );
    },
    async unreferencedAttachments(olderThan, limit) {
      return rows
        .filter((r) => r.createdAt < olderThan && !r.referenced)
        .slice(0, limit)
        .map(({ id, storageKey }) => ({ id, storageKey }));
    },
    async deleteUnreferenced(ids) {
      const gone = rows.filter((r) => ids.includes(r.id) && !r.referenced);
      for (const g of gone) rows.splice(rows.indexOf(g), 1);
      return gone.map(({ id, storageKey }) => ({ id, storageKey }));
    },
    async attachmentsPage(olderThan, afterId, limit) {
      return rows
        .filter((r) => r.createdAt < olderThan && (!afterId || r.id > afterId))
        .sort((a, b) => a.id.localeCompare(b.id))
        .slice(0, limit)
        .map(({ id, storageKey }) => ({ id, storageKey }));
    },
  };
  return { port, rows };
}

const row = (
  id: string,
  over: Partial<Row> = {},
): Row => ({
  id,
  storageKey: `k/${id}`,
  createdAt: old,
  referenced: true,
  ...over,
});

describe("reconcile", () => {
  it("deletes old objects that have no row", async () => {
    const b = fakeBucket({ "k/a": old, "k/orphan": old });
    const s = fakeStore([row("a")]);
    const r = await reconcile(b.port, s.port, { now: NOW });
    expect(b.deleted).toEqual(["k/orphan"]);
    expect(r.orphanObjectsDeleted).toBe(1);
    expect(r.errors).toEqual([]);
  });

  it("never touches objects younger than 24 hours", async () => {
    const b = fakeBucket({ "k/new-orphan": fresh });
    const r = await reconcile(b.port, fakeStore([]).port, { now: NOW });
    expect(b.deleted).toEqual([]);
    expect(r.orphanObjectsDeleted).toBe(0);
  });

  it("keeps objects whose row exists even if unreferenced and young", async () => {
    const b = fakeBucket({ "k/a": fresh });
    const s = fakeStore([row("a", { createdAt: fresh, referenced: false })]);
    await reconcile(b.port, s.port, { now: NOW });
    expect(b.deleted).toEqual([]);
    expect(s.rows).toHaveLength(1);
  });

  it("deletes old unreferenced rows and their objects", async () => {
    const b = fakeBucket({ "k/a": old, "k/b": old });
    const s = fakeStore([
      row("a", { referenced: false }),
      row("b", { referenced: true }),
    ]);
    const r = await reconcile(b.port, s.port, { now: NOW });
    expect(r.unreferencedAttachmentsDeleted).toBe(1);
    expect(b.deleted).toEqual(["k/a"]);
    expect(s.rows.map((x) => x.id)).toEqual(["b"]);
  });

  it("keeps young unreferenced rows (upload still in flight)", async () => {
    const b = fakeBucket({ "k/a": fresh });
    const s = fakeStore([row("a", { createdAt: fresh, referenced: false })]);
    const r = await reconcile(b.port, s.port, { now: NOW });
    expect(r.unreferencedAttachmentsDeleted).toBe(0);
    expect(b.deleted).toEqual([]);
  });

  it("reports rows with a missing object without deleting them", async () => {
    const b = fakeBucket({ "k/a": old });
    const s = fakeStore([row("a"), row("gone")]);
    const r = await reconcile(b.port, s.port, { now: NOW });
    expect(r.missingObjects).toEqual([{ id: "gone", storageKey: "k/gone" }]);
    expect(s.rows).toHaveLength(2);
    expect(r.attachmentsScanned).toBe(2);
  });

  it("does not report a row it just deleted as missing", async () => {
    const b = fakeBucket({});
    const s = fakeStore([row("a", { referenced: false })]);
    const r = await reconcile(b.port, s.port, { now: NOW });
    expect(r.unreferencedAttachmentsDeleted).toBe(1);
    expect(r.missingObjects).toEqual([]);
  });

  it("works in bounded batches and continues across pages", async () => {
    const objects: Record<string, Date> = {};
    for (let i = 0; i < 25; i++) objects[`k/o${String(i).padStart(2, "0")}`] = old;
    const b = fakeBucket(objects);
    const r = await reconcile(b.port, fakeStore([]).port, {
      now: NOW,
      batchSize: 10,
      maxPages: 10,
    });
    expect(r.orphanObjectsDeleted).toBe(25);
    expect(r.objectsScanned).toBe(25);
  });

  it("stops at maxPages and leaves the rest for the next run", async () => {
    const objects: Record<string, Date> = {};
    for (let i = 0; i < 25; i++) objects[`k/o${String(i).padStart(2, "0")}`] = old;
    const b = fakeBucket(objects);
    const r = await reconcile(b.port, fakeStore([]).port, {
      now: NOW,
      batchSize: 10,
      maxPages: 2,
    });
    expect(r.objectsScanned).toBe(20);
    expect(b.map.size).toBe(5);
  });

  it("pages through rows with a keyset when checking for missing objects", async () => {
    const rows = Array.from({ length: 7 }, (_, i) => row(`r${i}`));
    const b = fakeBucket({});
    const r = await reconcile(b.port, fakeStore(rows).port, {
      now: NOW,
      batchSize: 3,
    });
    expect(r.attachmentsScanned).toBe(7);
    expect(r.missingObjects).toHaveLength(7);
  });

  it("resumes both scans past a full page of healthy files, then wraps around", async () => {
    const b = fakeBucket({ "k/a": old, "k/b": old, "k/orphan": old });
    const s = fakeStore([row("a"), row("b"), row("gone")]);
    const options = { now: NOW, batchSize: 2, maxPages: 1 };
    const first = await reconcile(b.port, s.port, options);
    expect(first.missingObjects).toEqual([]);
    expect(b.deleted).toEqual([]);
    const second = await reconcile(b.port, s.port, { ...options, resume: first.next });
    expect(second.missingObjects.map(r => r.id)).toEqual(["gone"]);
    expect(b.deleted).toEqual(["k/orphan"]);
    expect(second.next).toEqual({});
  });

  it("counts a removed database row even when R2 deletion fails", async () => {
    const b = fakeBucket({});
    b.port.delete = async () => { throw new Error("offline"); };
    const s = fakeStore([row("a", { referenced: false })]);
    const report = await reconcile(b.port, s.port, { now: NOW });
    expect(report.errors).toEqual(["unreferenced attachments: offline"]);
    expect(report.unreferencedAttachmentsDeleted).toBe(1);
  });

  it("rejects invalid grace periods before deleting anything", async () => {
    const b = fakeBucket({ "k/new": fresh });
    for (const minAgeMs of [-1, NaN, Infinity]) {
      await expect(reconcile(b.port, fakeStore([]).port, { now: NOW, minAgeMs })).rejects.toThrow("minAgeMs");
    }
    expect(b.deleted).toEqual([]);
  });

  it("keeps going when one phase fails and reports the error", async () => {
    const b = fakeBucket({ "k/orphan": old });
    const s = fakeStore([row("gone")]);
    const failing: StorePort = {
      ...s.port,
      async unreferencedAttachments() {
        throw new Error("db down");
      },
    };
    const r = await reconcile(b.port, failing, { now: NOW });
    expect(r.errors).toEqual(["unreferenced attachments: db down"]);
    expect(r.orphanObjectsDeleted).toBe(1);
    expect(r.missingObjects).toHaveLength(1);
  });

  it("does not loop forever when candidates cannot be deleted", async () => {
    const b = fakeBucket({});
    let calls = 0;
    const store: StorePort = {
      ...fakeStore([]).port,
      async unreferencedAttachments() {
        calls++;
        return [{ id: "x", storageKey: "k/x" }];
      },
      async deleteUnreferenced() {
        return [];
      },
    };
    await reconcile(b.port, store, { now: NOW, batchSize: 1, maxPages: 50 });
    expect(calls).toBe(1);
  });
});
