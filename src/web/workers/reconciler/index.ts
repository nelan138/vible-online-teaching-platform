import type { ExportedHandler, R2Bucket } from "@cloudflare/workers-types";
import { createDb } from "../../server/db/client";
import { reconcile, type BucketPort, type ScanPosition } from "./reconcile";
import { createStore } from "./store";

export interface Env {
  R2_BUCKET: R2Bucket;
  DATABASE_URL: string;
  /** Test override for the 24 h grace period; leave unset in production. */
  MIN_AGE_MS?: string;
}

export const checkpointKey = "_vible/reconciler.json";
const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const managedFile = new RegExp(
  `^(?:courses/${uuid}/attachments|assignments/${uuid}/submissions/${uuid})/${uuid}[.]bin$`,
  "i",
);

function r2Port(bucket: R2Bucket): BucketPort {
  return {
    async list(cursor, limit) {
      // A saved key remains usable across runs, even if that object was deleted.
      const res = await bucket.list({ startAfter: cursor, limit });
      return {
        objects: res.objects.map(o => ({ key: o.key, uploaded: o.uploaded })),
        cursor: res.truncated ? res.objects.at(-1)?.key : undefined,
      };
    },
    async delete(keys) {
      // R2 accepts at most 1000 keys per call.
      for (let i = 0; i < keys.length; i += 1000) {
        await bucket.delete(keys.slice(i, i + 1000));
      }
    },
    async exists(key) {
      return (await bucket.head(key)) !== null;
    },
  };
}

export async function run(env: Env) {
  const checkpoint = await env.R2_BUCKET.get(checkpointKey);
  const resume = await checkpoint?.json<ScanPosition>();
  return runJob(
    r2Port(env.R2_BUCKET), env.DATABASE_URL, resume,
    (next) => env.R2_BUCKET.put(checkpointKey, JSON.stringify(next)),
    env.MIN_AGE_MS === undefined ? undefined : Number(env.MIN_AGE_MS.trim() || NaN),
  );
}

export async function runJob(
  bucket: BucketPort,
  databaseUrl: string,
  resume: ScanPosition | undefined,
  save: (next: ScanPosition) => Promise<unknown>,
  minAgeMs?: number,
) {
  // Restrict both storage scans and database-sourced deletions to Vible files.
  const managed: BucketPort = {
    async list(cursor, limit) {
      const page = await bucket.list(cursor, limit);
      return { ...page, objects: page.objects.filter(o => managedFile.test(o.key)) };
    },
    async delete(keys) {
      const files = keys.filter(key => managedFile.test(key));
      if (files.length) await bucket.delete(files);
    },
    exists: key => bucket.exists(key),
  };
  const report = await reconcile(managed, createStore(createDb(databaseUrl)), { resume, minAgeMs });
  const { next, ...stats } = report;
  if (resume || next.objectKey || next.attachmentId) {
    await save(next);
  }
  console.log(
    JSON.stringify({
      ...stats,
      // Keep the log line small; the count is what matters at scale.
      missingObjects: report.missingObjects.slice(0, 100),
      missingObjectsTotal: report.missingObjects.length,
    }),
  );
  if (report.errors.length > 0) {
    // Fail the invocation so errors are visible in the scheduler.
    throw new Error(report.errors.join("; "));
  }
  return report;
}

export default {
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(run(env));
  },
} satisfies ExportedHandler<Env>;
