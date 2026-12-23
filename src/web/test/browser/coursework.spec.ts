import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { zip } from "../archives";
import { action, button, checkFile, createCourse, deadline, enroll, expect, get, headers, lesson, test } from "./fixtures";

async function assignment(course: Awaited<ReturnType<typeof createCourse>>, name: string) {
  const { page } = course.owner;
  const result = await page.request.post(course.api + "/assignments", {
    headers: headers(page), data: { name, dueDate: deadline(), allowLate: false },
  });
  expect(result.status()).toBe(201);
  return (await result.json()).id as string;
}

test("TC-09 publish, download and delete a real archive", async ({ register }) => {
  const owner = await register("teacher");
  const student = await register("student");
  const course = await createCourse(owner);
  await enroll(course, student);
  const { page } = owner;
  await page.goto(course.url);
  await action(page, "Add content");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Week 1");
  await dialog.locator("input[type=file]").setInputFiles(lesson);
  await button(page, "Publish").click();
  await expect(dialog).toBeHidden();
  const list = await get(student.page, course.api + "/contents");
  expect(list).toHaveLength(1);
  const path = `/api/attachments/${list[0].files[0].id}`;
  await student.page.goto(course.url);
  const [download] = await Promise.all([
    student.page.waitForEvent("download"),
    button(student.page, lesson.name).click(),
  ]);
  expect(download.suggestedFilename()).toBe(lesson.name);
  expect(lesson.buffer.equals(await readFile(await download.path()))).toBe(true);
  await button(page, "Actions for Week 1").click();
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(await get(student.page, course.api + "/contents")).toEqual([]);
  await checkFile(student.page, path, [403, 404]);
});

test("TC-13 save and reopen the deadline and both late settings", async ({ register }) => {
  const owner = await register("teacher");
  const student = await register("student");
  const course = await createCourse(owner);
  await enroll(course, student);
  const { page } = owner;
  const due = deadline();
  const dialog = page.getByRole("dialog");
  const toggle = dialog.getByRole("checkbox", { name: "Allow late submissions" });
  await page.goto(course.url);
  await action(page, "Add assignment");
  await dialog.getByLabel("Name").fill("Worksheet 1");
  await dialog.getByLabel("Deadline").fill(due.slice(0, 16));
  await expect(toggle).not.toBeChecked();
  await button(page, "Publish").click();
  await expect(dialog).toBeHidden();

  async function reopen(session: Page, allowLate: boolean) {
    await session.goto(course.url);
    await expect(session.getByRole("heading", { name: "Worksheet 1" })).toBeVisible();
    await expect(session.locator("time[datetime]")).toHaveAttribute("datetime", due);
    await expect(session.getByText(allowLate ? "Late submissions allowed" : "No late submissions")).toBeVisible();
    expect(await get(session, course.api + "/assignments")).toEqual([
      expect.objectContaining({ name: "Worksheet 1", dueDate: due, allowLate }),
    ]);
  }

  await reopen(page, false);
  await button(page, "Actions for Worksheet 1").click();
  await page.getByRole("menuitem", { name: "Late submissions" }).click();
  await toggle.click();
  await button(page, "Save").click();
  await expect(dialog).toBeHidden();
  await reopen(page, true);
  await reopen(student.page, true);
});

test("TC-20 a pending request in B does not extend access from A", async ({ register }) => {
  const a = await createCourse(await register("teacher"), "Course A");
  const b = await createCourse(await register("teacher"), "Course B");
  const student = await register("student");
  const { page } = student;
  await enroll(a, student);
  await enroll(b, student, "pending");
  const a1 = await assignment(a, "Visible A1");
  const b1 = await assignment(b, "Restricted B1");
  await page.goto(a.url);
  await expect(page.getByRole("heading", { name: "Visible A1" })).toBeVisible();
  await expect(page.getByText("Restricted B1")).toHaveCount(0);
  expect(await get(page, `${a.api}/assignments/${a1}`)).toMatchObject({ id: a1 });
  for (const path of [b.api + "/assignments", `${b.api}/assignments/${b1}`]) {
    const response = await page.request.get(path);
    expect(response.status()).toBe(403);
    expect(await response.text()).not.toContain("Restricted B1");
  }
  expect(await get(page, "/api/enrollments")).toEqual(expect.arrayContaining([
    expect.objectContaining({ courseId: b.id, status: "pending" }),
  ]));
});

test("TC-16 replace a submission through the student controls and reopen it", async ({ register }) => {
  const course = await createCourse(await register("teacher"));
  const student = await register("student");
  await enroll(course, student);
  await assignment(course, "Worksheet");
  const { page } = student;
  await page.goto(course.url);
  const submit = button(page, "Submit file");
  const withdraw = button(page, "Withdraw submission");

  for (const name of ["a.zip", "b.zip"]) {
    const [picker] = await Promise.all([page.waitForEvent("filechooser"), submit.click()]);
    const buffer = zip(name);
    await picker.setFiles({ name, mimeType: "application/zip", buffer });
    await expect(button(page, name)).toBeVisible();
    await expect(withdraw).toBeEnabled();
    await expect(submit).toHaveCount(0);
    await page.reload();
    await expect(withdraw).toBeEnabled();
    await expect(submit).toHaveCount(0);
    const [download] = await Promise.all([page.waitForEvent("download"), button(page, name).click()]);
    expect(buffer.equals(await readFile(await download.path()))).toBe(true);
    if (name === "a.zip") {
      await withdraw.click();
      await button(page, "Withdraw").click();
      await expect(submit).toBeEnabled();
      await expect(withdraw).toHaveCount(0);
    }
  }
  await expect(button(page, "a.zip")).toHaveCount(0);
  expect(await get(page, "/api/submissions")).toHaveLength(1);
});

for (const status of [400, 500, 409]) {
  test(`TC-19 a failed upload (${status}) never displays a success message`, async ({ register }) => {
    const course = await createCourse(await register("teacher"));
    const student = await register("student");
    await enroll(course, student);
    const id = await assignment(course, "Worksheet");
    const { page } = student;
    await page.goto(course.url);
    await page.route(`**/api/assignments/${id}/submissions/me`, route =>
      route.fulfill({ status, json: { message: "Upload failed" } }));
    const [picker] = await Promise.all([page.waitForEvent("filechooser"), button(page, "Submit file").click()]);
    await picker.setFiles(lesson);
    await expect(page.getByText("Could not submit the file", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Submission received", { exact: true })).toHaveCount(0);
    await expect(button(page, "Withdraw submission")).toHaveCount(0);
    await expect(button(page, "Submit file")).toBeEnabled();
  });
}
