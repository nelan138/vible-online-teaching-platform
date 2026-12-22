import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { request, type APIRequestContext } from "@playwright/test";
import pg from "pg";
import type { Enrollment } from "#shared/types/enrollment";

// PA4 NFR-01. Only an explicit, isolated deployment is eligible for this run.
const { PERF_URL, PERF_DATABASE_URL, PERF_PASSWORD_PREFIX, PERF_BUILD } = process.env;
assert(PERF_URL && PERF_DATABASE_URL && PERF_PASSWORD_PREFIX && PERF_BUILD,
  "Set PERF_URL, PERF_DATABASE_URL, PERF_PASSWORD_PREFIX and PERF_BUILD for the isolated performance deployment.");
const target = new URL(PERF_URL);
assert.equal(target.protocol, "https:");
const db = new pg.Client({ connectionString: PERF_DATABASE_URL });
await db.connect();
try {
  const { rows } = await db.query(`
    SELECT (SELECT count(*)::int FROM courses) AS courses,
           (SELECT count(*)::int FROM enrollments) AS enrollments,
           (SELECT count(*)::int FROM contents) AS materials,
           (SELECT count(*)::int FROM assignments) AS assignments`);
  assert.deepEqual(rows[0], { courses: 20, enrollments: 500, materials: 200, assignments: 200 },
    "Use the dedicated PA4 load dataset. Mixed or incomplete datasets invalidate the measurement.");
} finally {
  await db.end();
}

type Student = { session: APIRequestContext; courses: string[] };
const sessions: APIRequestContext[] = [];
const students: Student[] = [];
const routes = ["enrollments", "contents", "assignments"] as const;
const measurements = routes.map(() => ({ milliseconds: [] as number[], serverErrors: 0, invalid: 0 }));

async function prepare() {
  const courseCounts = new Map<string, number>();
  for (let i = 1; i <= 50; i++) {
    const name = "load" + String(i).padStart(2, "0");
    const session = await request.newContext({
      baseURL: target.origin, timeout: 10_000,
      extraHTTPHeaders: { Origin: target.origin, "X-Requested-With": "XMLHttpRequest" },
    });
    sessions.push(session);
    const login = await session.post("/api/auth/login", {
      data: { email: name + "@vible.test", password: PERF_PASSWORD_PREFIX + name }, maxRedirects: 0,
    });
    assert.equal(login.status(), 200, `Login failed for ${name}`);
    const response = await session.get("/api/enrollments");
    assert.equal(response.status(), 200);
    const rows: Enrollment[] = await response.json();
    const courses = rows.filter(row => row.status === "approved").map(row => row.courseId);
    assert.equal(new Set(courses).size, 10);
    for (const id of courses) courseCounts.set(id, (courseCounts.get(id) ?? 0) + 1);
    students.push({ session, courses });
  }
  assert.equal(courseCounts.size, 20);
  for (const count of courseCounts.values()) assert.equal(count, 25);
}

async function sample(student: Student, index: number, tick: number, measured: boolean) {
  const routeIndex = (index + tick) % routes.length;
  const route = routes[routeIndex]!;
  const course = student.courses[Math.floor(tick / routes.length) % student.courses.length]!;
  const path = route === "enrollments" ? "/api/enrollments" : `/api/courses/${course}/${route}`;
  const stats = measurements[routeIndex]!;
  const start = performance.now();
  let elapsed = 0;
  try {
    const response = await student.session.get(path, { maxRedirects: 0 });
    elapsed = performance.now() - start;
    try {
      if (response.status() >= 500) {
        if (measured) stats.serverErrors++;
        return;
      }
      const rows = await response.json();
      const valid = response.status() === 200 && Array.isArray(rows) && rows.length === 10 &&
        rows.every(row => route === "enrollments"
          ? row.status === "approved" && student.courses.includes(row.courseId)
          : row.courseId === course);
      if (measured && !valid) stats.invalid++;
    } finally {
      await response.dispose();
    }
  } catch {
    if (measured) stats.invalid++;
  } finally {
    if (measured) stats.milliseconds.push(elapsed || performance.now() - start);
  }
}

async function phase(rounds: number, measured: boolean) {
  const start = performance.now();
  const pending: Promise<void>[] = [];
  for (let tick = 0; tick < rounds; tick++) {
    await sleep(Math.max(0, start + tick * 5000 - performance.now()));
    students.forEach((student, index) => pending.push(sample(student, index, tick, measured)));
  }
  await sleep(Math.max(0, start + rounds * 5000 - performance.now()));
  await Promise.all(pending);
}

try {
  await prepare();
  const probe = performance.now();
  const health = await sessions[0]!.get("/api/health");
  assert.equal(health.status(), 200);
  console.log({ build: PERF_BUILD, host: target.host, started: new Date().toISOString(),
    runtime: process.version, platform: process.platform, healthRoundTripMs: performance.now() - probe });
  await phase(12, false);
  await phase(120, true);
  const report = measurements.map(({ milliseconds, serverErrors, invalid }, i) => {
    milliseconds.sort((a, b) => a - b);
    const count = milliseconds.length;
    const p95 = milliseconds[Math.ceil(count * 0.95) - 1]!;
    return { route: routes[i], count, p95, serverErrors, errorPercent: 100 * serverErrors / count, invalid,
      pass: count === 2000 && p95 <= 2000 && serverErrors / count < 0.01 && invalid === 0 };
  });
  console.table(report);
  if (!report.every(row => row.pass)) process.exitCode = 1;
} finally {
  await Promise.all(sessions.map(session => session.dispose()));
}
