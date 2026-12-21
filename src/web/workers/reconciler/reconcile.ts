/**
 * Two-way reconciliation between R2 and the `attachments` table (ADR-004,
 * section 2 step 5). Everything here is pure orchestration over two small
 * ports, so it can be tested without R2 or Postgres.
 */

export interface ObjectInfo {
  key: string;
  uploaded: Date;
}

export interface ObjectPage {
  objects: ObjectInfo[];
  /** Undefined when the listing is finished. */
  cursor?: string;
}

export interface BucketPort {
  list(cursor: string | undefined, limit: number): Promise<ObjectPage>;
  delete(keys: string[]): Promise<void>;
  exists(key: string): Promise<boolean>;
}

export interface AttachmentRef {
  id: string;
  storageKey: string;
}

export interface StorePort {
  /** Which of these keys have an `attachments` row. */
  existingKeys(keys: string[]): Promise<Set<string>>;
  /** Old rows that no content, assignment or submission points to. */
  unreferencedAttachments(
    olderThan: Date,
    limit: number,
  ): Promise<AttachmentRef[]>;
  /** Deletes the rows that are still unreferenced; returns what was deleted. */
  deleteUnreferenced(ids: string[]): Promise<AttachmentRef[]>;
  /** Keyset page over old rows, ordered by id. */
  attachmentsPage(
    olderThan: Date,
    afterId: string | undefined,
    limit: number,
  ): Promise<AttachmentRef[]>;
}

export interface ScanPosition {
  objectKey?: string;
  attachmentId?: string;
}

export interface ReconcileOptions {
  resume?: ScanPosition;
  now?: Date;
  /** Anything younger than this is left alone, so in-flight uploads survive. */
  minAgeMs?: number;
  batchSize?: number;
  /** Pages per phase per run; the rest continues on the next run. */
  maxPages?: number;
}

export interface ReconcileReport {
  next: ScanPosition;
  orphanObjectsDeleted: number;
  unreferencedAttachmentsDeleted: number;
  objectsScanned: number;
  attachmentsScanned: number;
  /** Rows whose object is gone. Reported only, never deleted. */
  missingObjects: AttachmentRef[];
  errors: string[];
}

export const DAY_MS = 24 * 60 * 60 * 1000;
const EXISTS_CONCURRENCY = 25;

export async function reconcile(
  bucket: BucketPort,
  store: StorePort,
  options: ReconcileOptions = {},
): Promise<ReconcileReport> {
  const now = options.now ?? new Date();
  const batchSize = options.batchSize ?? 500;
  const maxPages = options.maxPages ?? 10;
  const minAgeMs = options.minAgeMs ?? DAY_MS;
  if (!Number.isSafeInteger(minAgeMs) || minAgeMs < 0) throw new Error("Invalid minAgeMs");
  const cutoff = new Date(now.getTime() - minAgeMs);

  const report: ReconcileReport = {
    next: { ...options.resume },
    orphanObjectsDeleted: 0,
    unreferencedAttachmentsDeleted: 0,
    objectsScanned: 0,
    attachmentsScanned: 0,
    missingObjects: [],
    errors: [],
  };

  // Order matters: rows go first so phase 3 does not report them as missing,
  // and an object left behind by a failed delete is caught by phase 2.
  const phases: Array<[string, () => Promise<void>]> = [
    ["unreferenced attachments", removeUnreferenced],
    ["orphan objects", removeOrphanObjects],
    ["missing objects", findMissingObjects],
  ];
  for (const [name, run] of phases) {
    try {
      await run();
    } catch (err) {
      report.errors.push(
        `${name}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
  return report;

  async function removeUnreferenced() {
    for (let page = 0; page < maxPages; page++) {
      const candidates = await store.unreferencedAttachments(
        cutoff,
        batchSize,
      );
      if (candidates.length === 0) return;
      // Row first, object second: a row that became referenced meanwhile
      // survives, and a failed object delete leaves an orphan for phase 2.
      const deleted = await store.deleteUnreferenced(
        candidates.map((c) => c.id),
      );
      report.unreferencedAttachmentsDeleted += deleted.length;
      if (deleted.length > 0) {
        await bucket.delete(deleted.map((d) => d.storageKey));
      }
      // Nothing deleted means the same candidates would come back forever.
      if (deleted.length === 0 || candidates.length < batchSize) return;
    }
  }

  async function removeOrphanObjects() {
    for (let page = 0; page < maxPages; page++) {
      const result = await bucket.list(report.next.objectKey, batchSize);
      report.objectsScanned += result.objects.length;
      const old = result.objects.filter((o) => o.uploaded < cutoff);
      if (old.length > 0) {
        const known = await store.existingKeys(old.map((o) => o.key));
        const orphans = old.filter((o) => !known.has(o.key));
        if (orphans.length > 0) {
          await bucket.delete(orphans.map((o) => o.key));
          report.orphanObjectsDeleted += orphans.length;
        }
      }
      if (result.cursor === undefined) {
        delete report.next.objectKey;
        return;
      }
      report.next.objectKey = result.cursor;
    }
  }

  async function findMissingObjects() {
    for (let page = 0; page < maxPages; page++) {
      const rows = await store.attachmentsPage(cutoff, report.next.attachmentId, batchSize);
      report.attachmentsScanned += rows.length;
      for (let i = 0; i < rows.length; i += EXISTS_CONCURRENCY) {
        const chunk = rows.slice(i, i + EXISTS_CONCURRENCY);
        const present = await Promise.all(
          chunk.map((r) => bucket.exists(r.storageKey)),
        );
        chunk.forEach((row, j) => {
          if (!present[j]) report.missingObjects.push(row);
        });
      }
      const last = rows[rows.length - 1];
      if (!last || rows.length < batchSize) {
        delete report.next.attachmentId;
        return;
      }
      report.next.attachmentId = last.id;
    }
  }
}
