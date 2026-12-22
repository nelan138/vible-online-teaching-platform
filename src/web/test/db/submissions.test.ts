import { sql } from "drizzle-orm";
import { createError, defineEventHandler, getRouterParam, type H3Event } from "h3";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { SessionUser } from "#shared/auth";
import type { Submission } from "#shared/types/submission";
import { createDb } from "../../server/db/client";
import { assignments, attachments, courses, enrollments, submissions, users } from "../../server/db/schema";
import { authorizeDownload } from "../../server/services/attachments";
import { getOwnSubmission } from "../../server/services/submissions";
import { deleteOnFailure, uploadWriteRejected } from "../../server/utils/upload";
import { requireRole, uuidParam } from "../../server/utils/session";
import { getR2Bucket, streamUpload } from "../../server/utils/upload-event";
import { zip } from "../archives";
import { fakeR2 } from "../bucket";
import { db, hash, pool, TEST_DB_NAME, truncateAll } from "./helpers";

const url = process.env.TEST_DATABASE_URL ??
  `postgres://postgres:postgres@db.localtest.me:5432/${TEST_DB_NAME}`;
const serviceDb = createDb(url);
const due = Date.UTC(2030, 0, 2, 12);
const files = { "a.zip": zip("Original answer"), "b.zip": zip("Replacement answer") };
const variants = [false, true].flatMap(allowLate =>
  [-1, 0, 1].map(seconds => ({ allowLate, seconds })),
);

let bucket: ReturnType<typeof fakeR2>;
let student: SessionUser;
let peer: SessionUser;
let assignmentId: string;
let submit: typeof import("../../server/api/assignments/[assignmentId]/submissions/me.put").default;
let withdraw: typeof import("../../server/api/assignments/[assignmentId]/submissions/[submissionId].delete").default;

// Supply Nitro's bindings at the route boundary. The handlers, access checks,
// streaming, transaction and compensation code all run against the test database.
beforeAll(async () => {
  const { rows } = await serviceDb.execute(sql`SELECT current_database() AS name`);
  expect(rows[0]?.name).toBe(TEST_DB_NAME);
  const bindings = {
    createError, defineEventHandler, deleteOnFailure, getR2Bucket, getRouterParam, streamUpload,
    requireRole, uuidParam, uploadWriteRejected,
    useDb: () => serviceDb,
    getRequestHeader: (event: H3Event, key: string) => event.context.headers[key],
    getRequestWebStream: (event: H3Event) => event.context.body,
    setResponseStatus: (event: H3Event, code: number) => { event.context.status = code; },
    sendNoContent: (event: H3Event) => { event.context.status = 204; },
  };
  for (const [key, binding] of Object.entries(bindings)) vi.stubGlobal(key, binding);
  submit = (await import("../../server/api/assignments/[assignmentId]/submissions/me.put")).default;
  withdraw = (await import("../../server/api/assignments/[assignmentId]/submissions/[submissionId].delete")).default;
});

beforeEach(async () => {
  await truncateAll();
  bucket = fakeR2();
  student = { id: crypto.randomUUID(), role: "student", v: 1 };
  peer = { id: crypto.randomUUID(), role: "student", v: 1 };
  assignmentId = crypto.randomUUID();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(due - 2000);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await pool.end();
});

async function setup(allowLate: boolean) {
  const teacherId = crypto.randomUUID();
  const courseId = crypto.randomUUID();
  await db.insert(users).values([
    { id: teacherId, email: "t@case.test", role: "teacher", name: "T", passwordHash: hash },
    { id: student.id, email: "s@case.test", role: "student", name: "S", passwordHash: hash },
    { id: peer.id, email: "p@case.test", role: "student", name: "Peer", passwordHash: hash },
  ]);
  await db.insert(courses).values({ id: courseId, title: "Course", teacherId, inviteCode: "PA4TEST1" });
  await db.insert(enrollments).values([student, peer].map(({ id }) => ({
    courseId, studentId: id, status: "approved" as const, requestedAt: new Date(), decidedAt: new Date(),
  })));
  await db.insert(assignments).values({ id: assignmentId, courseId, title: "A", dueAt: new Date(due), allowLate });
}

function request(user: SessionUser, submissionId?: string) {
  const pending: Promise<unknown>[] = [];
  const event = {
    node: { req: {} }, // No Node iterator, so the handler reads the supplied Web stream.
    context: { user, params: { assignmentId, submissionId }, cloudflare: { env: { R2_BUCKET: bucket.r2 } } },
    waitUntil: (p: Promise<unknown>) => pending.push(p),
  } as unknown as H3Event;
  return { event, pending };
}

async function upload(user: SessionUser, name: keyof typeof files, sent = files[name].length) {
  const { event, pending } = request(user);
  event.context.headers = {
    "content-type": "application/zip", "content-length": String(files[name].length), "x-file-name": name,
  };
  event.context.body = new Response(files[name].subarray(0, sent)).body;
  try {
    const result = await submit(event);
    expect(event.context.status).toBe(201);
    return result;
  } catch (error) {
    expect(event.context.status).not.toBe(201);
    throw error;
  } finally {
    await Promise.all(pending);
  }
}

async function remove(user: SessionUser, id: string) {
  const { event, pending } = request(user, id);
  await withdraw(event);
  await Promise.all(pending);
  expect(event.context.status).toBe(204);
}

async function onlySubmission(saved: Submission, name: keyof typeof files, late: boolean) {
  expect(saved).toMatchObject({ studentId: student.id, assignmentId, attachment: { name }, isLate: late });
  expect(await getOwnSubmission(serviceDb, student, assignmentId)).toEqual(saved);
  expect(await db.select({ id: submissions.id }).from(submissions)).toEqual([{ id: saved.id }]);
  expect(await db.select({ id: attachments.id }).from(attachments)).toEqual([{ id: saved.attachment.id }]);
  const file = await authorizeDownload(serviceDb, student, saved.attachment.id);
  expect([...bucket.stored.keys()]).toEqual([file.storageKey]);
  expect(files[name].equals(bucket.stored.get(file.storageKey)!.bytes)).toBe(true);
}

async function empty() {
  expect(await db.select().from(submissions)).toHaveLength(0);
  expect(await db.select().from(attachments)).toHaveLength(0);
  expect(bucket.stored.size).toBe(0);
}

const closed = { statusCode: 403, data: { code: "DEADLINE_PASSED" } };
const duplicate = { statusCode: 409, data: { code: "ALREADY_SUBMITTED" } };

for (const { allowLate, seconds } of variants) {
  const at = due + seconds * 1000;
  const late = seconds > 0;
  const blocked = late && !allowLate;
  const label = `D${seconds < 0 ? "" : "+"}${seconds}s, allowLate=${allowLate}`;

  if (!late) it(`TC-14 first upload at ${label}`, async () => {
    await setup(allowLate);
    vi.setSystemTime(at);
    const saved = await upload(student, "a.zip");
    expect(saved.submittedAt).toBe(new Date(at).toISOString());
    await onlySubmission(saved, "a.zip", false);
  });

  it(`TC-16 duplicate preserves the original at ${label}`, async () => {
    await setup(allowLate);
    const saved = await upload(student, "a.zip");
    vi.setSystemTime(at);
    await expect(upload(student, "b.zip")).rejects.toMatchObject(blocked ? closed : duplicate);
    await onlySubmission(saved, "a.zip", false);
  });

  it(`${late ? "TC-17" : "TC-16"} owner withdrawal and replacement at ${label}`, async () => {
    await setup(allowLate);
    const saved = await upload(student, "a.zip");
    vi.setSystemTime(at);
    if (blocked) {
      await expect(remove(student, saved.id)).rejects.toMatchObject(closed);
      await onlySubmission(saved, "a.zip", false);
      return;
    }
    await remove(student, saved.id);
    await empty();
    const replacement = await upload(student, "b.zip");
    expect(replacement.id).not.toBe(saved.id);
    await onlySubmission(replacement, "b.zip", late);
  });

  it(`TC-17 another approved student cannot withdraw at ${label}`, async () => {
    await setup(allowLate);
    const saved = await upload(student, "a.zip");
    vi.setSystemTime(at);
    await expect(remove(peer, saved.id)).rejects.toMatchObject({ statusCode: 403, data: { code: "FORBIDDEN" } });
    await onlySubmission(saved, "a.zip", false);
  });
}

it("TC-15 the same student at D+1s can submit only to the late-enabled assignment", async () => {
  await setup(false);
  const closedId = assignmentId;
  const [original] = await db.select().from(assignments);
  const openId = crypto.randomUUID();
  await db.insert(assignments).values({ ...original!, id: openId, allowLate: true });
  vi.setSystemTime(due + 1000);
  await expect(upload(student, "a.zip")).rejects.toMatchObject(closed);
  await empty();
  assignmentId = openId;
  const saved = await upload(student, "a.zip");
  expect(saved.submittedAt).toBe(new Date(due + 1000).toISOString());
  await onlySubmission(saved, "a.zip", true);
  expect(await getOwnSubmission(serviceDb, student, closedId)).toBeNull();
});

const length = files["b.zip"].length;
const failures = [
  ...[8, Math.floor(length / 2), length - 2, length - 1].map(sent => ({ stage: "transfer", sent, status: 400 })),
  ...Array.from({ length: 3 }, () => ({ stage: "storage", sent: length, status: 500 })),
  ...Array.from({ length: 3 }, () => ({ stage: "database", sent: length, status: 409 })),
];

it.each(failures)("TC-19 failure $stage trial $#, $sent bytes", async ({ stage, sent, status }) => {
  await setup(false);
  const control = await upload(student, "a.zip");
  bucket.r2.put.mockClear();
  const attachmentId = crypto.randomUUID();
  const ids = vi.spyOn(crypto, "randomUUID").mockReturnValueOnce(attachmentId);
  if (stage === "storage") bucket.r2.put.mockRejectedValueOnce(new Error("Storage unavailable"));
  if (stage === "database") {
    // A real primary key collision on the second insert must roll back the first.
    ids.mockReturnValueOnce(control.id as ReturnType<typeof crypto.randomUUID>);
  }
  await expect(upload(peer, "b.zip", sent)).rejects.toMatchObject({ statusCode: status });
  const key = `assignments/${assignmentId}/submissions/${peer.id}/${attachmentId}.bin`;
  if (stage === "transfer") expect(bucket.r2.put).not.toHaveBeenCalled();
  else expect(bucket.r2.put.mock.calls[0]?.[0]).toBe(key);
  if (stage === "database") expect(bucket.r2.delete).toHaveBeenCalledWith(key);
  expect(await getOwnSubmission(serviceDb, peer, assignmentId)).toBeNull();
  await onlySubmission(control, "a.zip", false);
}, 15_000);
