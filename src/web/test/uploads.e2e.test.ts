import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { sizedZip, zip } from "./archives";
import { Client, createCourse, dueDate, enroll, signUp, type TestCourse } from "./http";
import type { Content } from "#shared/types/content";
import type { Submission } from "#shared/types/submission";

const sample = (ext: string) => readFileSync(new URL(`./fixtures/sample.${ext}`, import.meta.url));
const office = "application/vnd.openxmlformats-officedocument";
const formats = [
  ["work.zip", "application/zip", zip("Worksheet")],
  ["image.jpg", "image/jpeg", sample("jpg")],
  ["image.jpeg", "image/jpeg", sample("jpg")],
  ["image.png", "image/png", sample("png")],
  ["notes.pdf", "application/pdf", sample("pdf")],
  ["notes.docx", office + ".wordprocessingml.document", sample("docx")],
  ["notes.pptx", office + ".presentationml.presentation", sample("pptx")],
  ["table.xlsx", office + ".spreadsheetml.sheet", sample("xlsx")],
  ["notes.txt", "text/plain", Buffer.from("Bài tập 1\n")],
] as const;
const invalid = [
  ["inert.exe", "application/x-msdownload", Buffer.from("inert sample")],
  ["wrong-mime.png", "application/pdf", sample("png")],
  ["wrong-content.pdf", "application/pdf", sample("png")],
] as const;
const sizes = [[0, 400], [20_971_519, 201], [20_971_520, 201], [20_971_521, 413]] as const;

let owner: Client;
let student: Client;
let otherTeacher: Client;
let fixture: TestCourse;
let course: string;

beforeAll(async () => {
  owner = (await signUp("teacher", "owner")).c;
  otherTeacher = (await signUp("teacher", "other")).c;
  const member = await signUp("student", "member");
  student = member.c;
  fixture = await createCourse(owner, "Materials");
  course = fixture.path;
  await enroll(fixture, member);
}, 30_000);

async function readBack(client: Client, id: string, expected: Buffer) {
  const result = await client.req("GET", `/api/attachments/${id}`);
  expect(result.status).toBe(200);
  expect(expected.equals(result.bytes)).toBe(true);
}

async function materials(reader = student, path = course) {
  const list = await reader.req<Content[]>("GET", path + "/contents");
  expect(list.status).toBe(200);
  return list.body;
}

async function material(name: string, mimeType: string, bytes: Buffer, status = 201, reader = student, path = course) {
  const before = await materials(reader, path);
  const result = await owner.upload("PUT", path + "/attachments", bytes, name, mimeType);
  expect(result.status).toBe(status);
  if (status !== 201) {
    expect(result.body?.statusMessage ?? result.body?.message).toBeTruthy();
    expect(result.body?.id).toBeUndefined();
    expect(await materials(reader, path)).toEqual(before);
    return;
  }
  expect(result.body).toMatchObject({ name, mimeType, sizeBytes: bytes.length });
  if (mimeType === "text/plain") await readBack(owner, result.body.id, bytes);
  const published = await owner.req<Content>("POST", path + "/contents", {
    json: { name, attachmentIds: [result.body.id] },
  });
  expect(published.status).toBe(201);
  const current = await materials(reader, path);
  expect(current).toHaveLength(before.length + 1);
  expect(current.find(item => item.id === published.body.id)?.files).toEqual([result.body]);
  await readBack(reader, result.body.id, bytes);
  return published.body;
}

async function submission(name: string, mimeType: string, bytes: Buffer, status = 201, applicant = student) {
  // Always use an empty assignment. A duplicate response cannot satisfy a rejection case.
  const created = await owner.req("POST", course + "/assignments", {
    json: { name, dueDate: dueDate(), allowLate: true },
  });
  expect(created.status).toBe(201);
  const path = `/api/assignments/${created.body.id}/submissions/me`;
  const result = await applicant.upload("PUT", path, bytes, name, mimeType);
  expect(result.status).toBe(status);
  const current = await applicant.req<Submission | null>("GET", path);
  if (status !== 201) {
    expect(result.body?.statusMessage ?? result.body?.message).toBeTruthy();
    expect([200, 204]).toContain(current.status);
    expect(current.body).toBeNull();
    return;
  }
  expect(current.status).toBe(200);
  expect(current.body).toMatchObject({
    id: result.body.id, isLate: false, attachment: { name, mimeType, sizeBytes: bytes.length },
  });
  await readBack(applicant, current.body!.attachment.id, bytes);
}

for (const [id, target, upload] of [
  ["TC-10", "materials", material],
  ["TC-18", "submissions", submission],
] as const) {
  describe(target, () => {
    it.each(sizes)(id + " ZIP of %i bytes returns %i", async (size, status) => {
      const bytes = sizedZip(size);
      expect(bytes.length).toBe(size);
      const name = `boundary-${size}.zip`;
      if (target === "submissions") {
        const independent = await signUp("student", "boundary");
        await enroll(fixture, independent);
        await submission(name, "application/zip", bytes, status, independent.c);
      } else {
        await material(name, "application/zip", bytes, status);
      }
    }, 60_000);

    it.each(formats)("TC-11 reopens %s with identical bytes", async (name, type, data) => {
      await upload(name, type, data);
    }, 15_000);

    it.each(invalid)("TC-11 rejects %s without publishing", async (name, type, data) => {
      await upload(name, type, data, 415);
    }, 15_000);
  });
}

it("TC-12 a member and another teacher cannot publish or delete materials", async () => {
  // Isolate the management trial from the type and size trials.
  const isolated = await createCourse(owner, "Protected material");
  const member = await signUp("student", "reader");
  await enroll(isolated, member);
  const original = zip("Original material");
  const item = await material("lesson.zip", "application/zip", original, 201, member.c, isolated.path);
  const before = await materials(member.c, isolated.path);
  expect(before).toHaveLength(1);
  const second = zip("A second material");
  const staged = await owner.upload("PUT", isolated.path + "/attachments", second, "new.zip", "application/zip");
  expect(staged.status).toBe(201);
  for (const actor of [member.c, otherTeacher]) {
    expect((await actor.upload("PUT", isolated.path + "/attachments", second, "new.zip", "application/zip")).status).toBe(403);
    const publish = await actor.req("POST", isolated.path + "/contents", {
      json: { name: "Not authorized", attachmentIds: [staged.body.id] },
    });
    expect(publish.status).toBe(403);
    expect((await actor.req("DELETE", `${isolated.path}/contents/${item!.id}`)).status).toBe(403);
    expect(await materials(member.c, isolated.path)).toEqual(before);
    await readBack(member.c, item!.files[0]!.id, original);
  }
}, 30_000);
