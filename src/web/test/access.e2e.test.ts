import { beforeAll, describe, expect, it } from "vitest";
import { zip } from "./archives";
import { Client, createCourse, dueDate, enroll, signUp } from "./http";

const upload = (client: Client, path: string, name: string) =>
  client.upload("PUT", path, zip(name), name, "application/zip");

async function fixture() {
  const { c: owner } = await signUp("teacher", "owner");
  const course = await createCourse(owner, "Private course");
  const { path, inviteCode } = course;
  const other = await signUp("teacher", "other");
  const author = await signUp("student", "author");
  const peer = await signUp("student", "peer");
  const pending = await signUp("student", "pending");
  const rejected = await signUp("student", "rejected");
  const removed = await signUp("student", "removed");
  const stranger = await signUp("student", "stranger");
  await enroll(course, author);
  await enroll(course, peer);
  await enroll(course, pending, "pending");
  await enroll(course, rejected, "rejected");
  await enroll(course, removed);
  expect((await owner.req("DELETE", `${path}/enrollments/${removed.id}`)).status).toBe(204);

  const files = path + "/attachments";
  const lesson = await upload(owner, files, "private-lesson.zip");
  const brief = await upload(owner, files, "private-brief.zip");
  expect(lesson.status).toBe(201);
  expect(brief.status).toBe(201);
  const material = await owner.req("POST", path + "/contents", {
    json: { name: "Private lesson", attachmentIds: [lesson.body.id] },
  });
  const task = await owner.req("POST", path + "/assignments", {
    json: { name: "Private assignment", dueDate: dueDate(), attachmentIds: [brief.body.id] },
  });
  expect(material.status).toBe(201);
  expect(task.status).toBe(201);
  const submissions = `/api/assignments/${task.body.id}/submissions`;
  const saved = await upload(author.c, submissions + "/me", "private-answer.zip");
  expect(saved.status).toBe(201);
  return {
    owner, author, peer, pending, inviteCode, path, files, submissions,
    lesson: lesson.body, brief: brief.body, saved: saved.body,
    content: `${path}/contents/${material.body.id}`,
    assignment: `${path}/assignments/${task.body.id}`,
    sessions: {
      anonymous: new Client(), otherTeacher: other.c, student: author.c, peer: peer.c,
      pending: pending.c, rejected: rejected.c, removed: removed.c, stranger: stranger.c,
    },
  };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;
let data: Fixture;

async function snapshot() {
  const { path, owner, submissions, lesson, brief, saved } = data;
  const rows = [];
  for (const url of [path, path + "/enrollments", path + "/contents", path + "/assignments", submissions]) {
    const result = await owner.req("GET", url);
    expect(result.status, url).toBe(200);
    rows.push(result.body);
  }
  for (const file of [lesson, brief, saved.attachment]) {
    const download = await owner.req("GET", "/api/attachments/" + file.id);
    expect(download.status).toBe(200);
    expect(zip(file.name).equals(download.bytes)).toBe(true);
  }
  return rows;
}

describe("NFR-02 protected reads, writes and file access", () => {
  beforeAll(async () => { data = await fixture(); }, 60_000);

  it.each(["anonymous", "otherTeacher", "student", "peer", "pending", "rejected", "removed", "stranger"] as const)(
    "%s cannot read private data or change another user's records", async role => {
      const { path, content, files, assignment, lesson, brief, submissions, saved, pending, author } = data;
      const client = data.sessions[role];
      const member = role === "student" || role === "peer";
      const before = await snapshot();
      const denied = role === "anonymous" ? 401 : 403;
      const privateValues = [
        "Private course", "Private lesson", "Private assignment", data.inviteCode, pending.email,
        author.email, lesson.name, brief.name, saved.attachment.name, saved.attachment.storageKey,
      ];
      async function reject(method: string, url: string, json?: object) {
        const result = method === "PUT"
          ? await upload(client, url, "attempt.zip")
          : await client.req(method, url, { json });
        expect(result.status, `${method} ${url}`).toBe(denied);
        expect(result.headers.has("content-disposition")).toBe(false);
        const body = new TextDecoder().decode(result.bytes);
        for (const value of privateValues) expect(body).not.toContain(value);
      }

      for (const url of [path, path + "/contents", path + "/assignments", assignment]) {
        if (member) expect((await client.req("GET", url)).status).toBe(200);
        else await reject("GET", url);
      }
      for (const file of [lesson, brief, saved.attachment]) {
        const url = "/api/attachments/" + file.id;
        if (file === saved.attachment ? role === "student" : member) {
          const result = await client.req("GET", url);
          expect(result.status).toBe(200);
          expect(zip(file.name).equals(result.bytes)).toBe(true);
        } else await reject("GET", url);
      }
      if (role !== "otherTeacher") {
        await reject("GET", "/api/courses");
        await reject("POST", "/api/courses", { name: "Attempt" });
      }
      if (role === "anonymous" || role === "otherTeacher") {
        await reject("GET", "/api/enrollments");
        await reject("POST", "/api/enrollments", { inviteCode: data.inviteCode });
        await reject("GET", "/api/submissions");
      }
      await reject("GET", path + "/enrollments");
      await reject("PATCH", `${path}/enrollments/${pending.id}`, { status: "approved" });
      await reject("DELETE", `${path}/enrollments/${author.id}`);
      await reject("PATCH", path, { name: "Attempt" });
      await reject("PUT", files);
      await reject("POST", path + "/contents", { name: "Attempt" });
      await reject("POST", path + "/assignments", { name: "Attempt", dueDate: dueDate() });
      for (const [url, id] of [[content, lesson.id], [assignment, brief.id]]) {
        await reject("PATCH", url, { name: "Attempt" });
        await reject("DELETE", `${url}/attachments/${id}`);
        await reject("DELETE", url);
      }
      await reject("GET", submissions);
      if (!member) {
        await reject("GET", submissions + "/me");
        await reject("PUT", submissions + "/me");
      }
      if (role !== "student") await reject("DELETE", `${submissions}/${saved.id}`);
      await reject("DELETE", path);
      expect(await snapshot()).toEqual(before);
    }, 30_000,
  );

  it("TC-06 approved members can share the invitation", async () => {
    const { path, inviteCode, author } = data;
    const course = await author.c.req("GET", path);
    expect(course.status).toBe(200);
    expect(course.body.inviteCode).toBe(inviteCode);
  });

  it("TC-07 members see only approved classmates, with no pending or rejected students", async () => {
    const { path, sessions, author, peer } = data;
    const roster = await author.c.req("GET", path + "/participants");
    expect(roster.status).toBe(200);
    expect(roster.body).toHaveLength(2);
    expect(roster.body).toEqual(expect.arrayContaining([
      { studentId: author.id, studentName: expect.any(String) },
      { studentId: peer.id, studentName: expect.any(String) },
    ]));
    for (const outsider of [sessions.otherTeacher, sessions.pending, sessions.rejected, sessions.removed, sessions.stranger]) {
      expect((await outsider.req("GET", path + "/participants")).status).toBe(403);
    }
    expect((await sessions.anonymous.req("GET", path + "/participants")).status).toBe(401);
  });

  it("TC-04 / TC-07 / TC-13 reject invalid changes without persisting them", async () => {
    const { owner, path, author } = data;
    const before = await snapshot();
    const blank = { json: { name: "   " } };
    const owned = await owner.req("GET", "/api/courses");
    expect(owned.status).toBe(200);
    expect((await owner.req("POST", "/api/courses", blank)).status).toBe(400);
    expect((await owner.req("PATCH", path, blank)).status).toBe(400);
    expect((await owner.req("GET", "/api/courses")).body).toEqual(owned.body);
    const repeat = await owner.req("PATCH", `${path}/enrollments/${author.id}`, { json: { status: "rejected" } });
    expect(repeat.status).toBe(409);
    const invalid = await owner.req("POST", path + "/assignments", { json: { name: "Homework", dueDate: "tomorrow" } });
    expect(invalid.status).toBe(400);
    expect(await snapshot()).toEqual(before);
  }, 15_000);

  it("the owner manages materials and assignments but cannot submit or withdraw for a student", async () => {
    const { owner, submissions, saved, inviteCode } = data;
    expect((await owner.req("GET", "/api/enrollments")).status).toBe(403);
    expect((await owner.req("GET", "/api/submissions")).status).toBe(403);
    expect((await owner.req("GET", submissions + "/me")).status).toBe(403);
    expect((await owner.req("POST", "/api/enrollments", { json: { inviteCode } })).status).toBe(403);
    expect((await upload(owner, submissions + "/me", "attempt.zip")).status).toBe(403);
    expect((await owner.req("DELETE", `${submissions}/${saved.id}`)).status).toBe(403);
    expect((await owner.req("GET", submissions)).body.submissions).toEqual([saved]);

    const { path } = await createCourse(owner);
    for (const kind of ["contents", "assignments"]) {
      const file = await upload(owner, path + "/attachments", "Bài giảng.zip");
      expect(file.status).toBe(201);
      expect(file.body.storageKey).toMatch(/^courses\/[0-9a-f-]{36}\/attachments\/[0-9a-f-]{36}\.bin$/);
      const item = { name: "Lesson", dueDate: dueDate(), attachmentIds: [file.body.id] };
      const list = `${path}/${kind}`;
      const result = await owner.req("POST", list, { json: item });
      expect(result.status).toBe(201);
      expect((await owner.req("POST", list, { json: item })).status).toBe(400);
      const url = `${list}/${result.body.id}`;
      const download = await owner.req("GET", "/api/attachments/" + file.body.id);
      expect(download.headers.get("x-content-type-options")).toBe("nosniff");
      expect(download.headers.get("content-disposition")).toContain(encodeURIComponent("Bài giảng.zip"));
      const rename = await owner.req("PATCH", url, { json: { name: "Renamed" } });
      expect(rename.body.name).toBe("Renamed");
      expect((await owner.req("DELETE", `${url}/attachments/${file.body.id}`)).status).toBe(204);
      expect((await owner.req("GET", list)).body[0].files).toEqual([]);
      expect((await owner.req("DELETE", url)).status).toBe(204);
      expect((await owner.req("GET", list)).body).toEqual([]);
    }
  }, 20_000);
});

it("TC-16 simultaneous uploads accept exactly one, then withdrawal permits replacement", async () => {
  const owner = await signUp("teacher", "race-owner");
  const student = await signUp("student", "race-student");
  const course = await createCourse(owner.c);
  await enroll(course, student);
  const task = await owner.c.req("POST", course.path + "/assignments", { json: { name: "Work", dueDate: dueDate() } });
  expect(task.status).toBe(201);
  const path = `/api/assignments/${task.body.id}/submissions`;
  const results = await Promise.all(["a.zip", "b.zip"].map(name => upload(student.c, path + "/me", name)));
  expect(results.map(result => result.status).sort()).toEqual([201, 409]);
  const accepted = results.find(result => result.status === 201)!.body;
  expect((await student.c.req("GET", "/api/submissions")).body).toEqual([accepted]);
  expect((await student.c.req("DELETE", `${path}/${accepted.id}`)).status).toBe(204);
  const next = await upload(student.c, path + "/me", "replacement.zip");
  expect(next.status).toBe(201);
  expect((await owner.c.req("GET", path)).body.submissions).toEqual([next.body]);
}, 30_000);

it("TC-13 / TC-15 policy edits affect new uploads and preserve the late flag on accepted work", async () => {
  const { c: owner } = await signUp("teacher", "policy");
  const student = await signUp("student", "late");
  const course = await createCourse(owner);
  await enroll(course, student);
  const created = await owner.req("POST", course.path + "/assignments", {
    json: { name: "Closed", dueDate: new Date(Date.now() - 3_600_000).toISOString(), allowLate: false },
  });
  expect(created.status).toBe(201);
  const assignment = `${course.path}/assignments/${created.body.id}`;
  const path = `/api/assignments/${created.body.id}/submissions/me`;
  const submitText = () => student.c.upload("PUT", path, new TextEncoder().encode("Bài tập"), "work.txt", "text/plain");
  const denied = await submitText();
  expect(denied.status).toBe(403);
  expect(denied.body.data.code).toBe("DEADLINE_PASSED");
  expect((await student.c.req("GET", path)).body).toBeNull();
  const enabled = await owner.req("PATCH", assignment, { json: { allowLate: true } });
  expect(enabled.status).toBe(200);
  expect((await student.c.req("GET", assignment)).body.allowLate).toBe(true);
  const accepted = await submitText();
  expect(accepted.status).toBe(201);
  expect(accepted.body.attachment).toMatchObject({ name: "work.txt", mimeType: "text/plain" });
  expect(accepted.body.isLate).toBe(true);
  expect((await owner.req("PATCH", assignment, { json: { dueDate: dueDate() } })).status).toBe(200);
  expect((await student.c.req("GET", path)).body).toEqual(accepted.body);
}, 30_000);
