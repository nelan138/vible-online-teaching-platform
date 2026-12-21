import type { ExportedHandler, R2Bucket } from "@cloudflare/workers-types";
import { createDb } from "../../server/db/client";
import { reconcile, type BucketPort } from "./reconcile";
import { createStore } from "./store";

export interface Env {
  R2_BUCKET: R2Bucket;
  DATABASE_URL: string;
  /** Test override for the 24 h grace period; leave unset in production. */
  MIN_AGE_MS?: string;
}

function r2Port(bucket: R2Bucket): BucketPort {
  return {
    async list(cursor, limit) {
      const res = await bucket.list({ cursor, limit });
      return {
        objects: res.objects.map((o) => ({ key: o.key, uploaded: o.uploaded })),
        cursor: res.truncated ? res.cursor : undefined,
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
  const report = await reconcile(
    r2Port(env.R2_BUCKET),
    createStore(createDb(env.DATABASE_URL)),
    env.MIN_AGE_MS !== undefined ? { minAgeMs: Number(env.MIN_AGE_MS) } : {},
  );
  console.log(
    JSON.stringify({
      ...report,
      // Keep the log line small; the count is what matters at scale.
      missingObjects: report.missingObjects.slice(0, 100),
      missingObjectsTotal: report.missingObjects.length,
    }),
  );
  if (report.errors.length > 0) {
    // Fail the invocation so the failure shows up in Cloudflare's cron history.
    throw new Error(report.errors.join("; "));
  }
  return report;
}

export default {
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(run(env));
  },
} satisfies ExportedHandler<Env>;
