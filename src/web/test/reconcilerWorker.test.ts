import type { R2Bucket } from "@cloudflare/workers-types";
import { afterEach, expect, it, vi } from "vitest";
import { run } from "../workers/reconciler";
import { courseFileKey, submissionFileKey } from "../server/services/attachments";

vi.mock("../workers/reconciler/store", () => ({
  createStore: () => ({
    existingKeys: async () => new Set(),
    unreferencedAttachments: async () => [{ id: "a", storageKey: "unrelated.pdf" }],
    deleteUnreferenced: async () => [{ id: "a", storageKey: "unrelated.pdf" }],
    attachmentsPage: async () => [],
  }),
}));

afterEach(() => { vi.restoreAllMocks(); });

it("resumes after an unrelated key and only deletes Vible upload paths", async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  const uuid = crypto.randomUUID();
  const course = courseFileKey(uuid, uuid);
  const submission = submissionFileKey(uuid, uuid, uuid);
  const objects = [
    ...Array.from({ length: 10 }, (_, i) => `0-${i}`),
    submission, course, course + ".backup", "courses/manual.pdf",
  ].sort();
  let checkpoint: string | undefined;
  const deleted: string[] = [];
  const bucket = {
    async get() {
      return checkpoint ? { json: async () => JSON.parse(checkpoint!) } : null;
    },
    async put(_key: string, value: string) { checkpoint = value; },
    async list({ startAfter }: { startAfter?: string }) {
      // Model short pages, including pages with no objects eligible for deletion.
      const page = objects.filter(key => !startAfter || key > startAfter);
      return { objects: page.slice(0, 1).map(key => ({ key, uploaded: new Date(0) })), truncated: page.length > 1 };
    },
    async delete(keys: string[]) { deleted.push(...keys); },
  } as unknown as R2Bucket;
  const env = { R2_BUCKET: bucket, DATABASE_URL: "postgres://test:test@db.example.invalid/test" };
  const first = await run(env);
  expect(first.next.objectKey).toBe("0-9");
  expect(deleted).toEqual([]);
  const second = await run(env);
  expect(second.next).toEqual({});
  expect(deleted).toEqual([submission, course]);
  expect(second.orphanObjectsDeleted).toBe(2);
});
