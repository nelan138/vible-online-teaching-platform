import { action, button, checkFile, createCourse, enroll, expect, get, headers, material, test, uploadLesson } from "./fixtures";

test("TC-03 only the owner can publish, only the owner and approved students can read", async ({ page, register }) => {
  const owner = await register("teacher");
  const other = await register("teacher");
  const member = await register("student");
  const pending = await register("student");
  const course = await createCourse(owner);
  await enroll(course, member);
  await enroll(course, pending, "pending");
  const path = await material(course);
  for (const [session, readStatus, publishStatus] of [
    [owner.page, 200, 201],
    [other.page, 403, 403],
    [member.page, 200, 403],
    [pending.page, 403, 403],
    [page, 401, 401],
  ] as const) {
    await checkFile(session, path, [readStatus]);
    const id = await uploadLesson(course);
    const created = await session.request.post(course.api + "/contents", {
      headers: headers(session), data: { name: "Week 2", attachmentIds: [id] },
    });
    expect(created.status()).toBe(publishStatus);
    if (publishStatus !== 201) expect(await created.text()).not.toContain(id);
  }
  for (const { page } of [owner, member]) {
    await page.goto(course.url);
    await expect(page.getByRole("heading", { name: "Week 2" })).toBeVisible();
    await expect(button(page, "Add content")).toHaveCount(0);
    await expect(button(page, "Add assignment")).toHaveCount(0);
    if (page === owner.page) {
      await button(page, "Actions").click();
      await expect(button(page, "Add content")).toBeVisible();
      await expect(button(page, "Add assignment")).toBeVisible();
    } else {
      await expect(button(page, "Actions")).toHaveCount(0);
    }
    expect(await get(page, course.api + "/contents")).toHaveLength(2);
    await checkFile(page, path, [200]);
  }
});

test("TC-04 create and rename one course, rejecting blank names", async ({ register }) => {
  const owner = await register("teacher");
  const { page } = owner;
  await page.goto("/user/courses");
  for (const [operation, name, submit] of [
    ["Add course", "Biology", "Create"], ["Add course", "  ", "Create"],
    ["Rename course", "Biology II", "Save"], ["Rename course", "", "Save"],
  ] as const) {
    await action(page, operation);
    if (operation === "Rename course") await button(page, name ? "Biology" : "Biology II").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Course name").fill(name);
    await dialog.getByRole("button", { name: submit, exact: true }).click();
    if (!name.trim()) {
      await expect(dialog.getByText("Enter a course name.")).toBeVisible();
      await dialog.getByRole("button", { name: "Cancel" }).click();
    }
    await expect(dialog).toBeHidden();
  }
  await page.reload();
  await expect(page.getByRole("link", { name: "Biology II", exact: true })).toBeVisible();
  expect(await get(page, "/api/courses")).toEqual([expect.objectContaining({ name: "Biology II", teacherId: owner.id })]);
});

test("TC-05 the owner must confirm before a course disappears", async ({ register }) => {
  const owner = await register("teacher");
  const other = await register("teacher");
  const { page } = owner;
  const course = await createCourse(owner);
  const renamed = await other.page.request.patch(course.api, { headers: headers(other.page), data: { name: "Other" } });
  expect(renamed.status()).toBe(403);
  expect((await other.page.request.delete(course.api, { headers: headers(other.page) })).status()).toBe(403);
  for (const choice of ["Cancel", "Delete (1)"]) {
    await page.goto("/user/courses");
    expect(await get(page, course.api)).toMatchObject({ name: "Biology", teacherId: owner.id });
    await action(page, "Delete course(s)");
    await button(page, "Biology").click();
    await button(page, "Delete selected (1)").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Biology", { exact: true })).toBeVisible();
    await dialog.getByRole("button", { name: choice, exact: true }).click();
    await expect(dialog).toBeHidden();
  }
  await page.reload();
  await expect(button(page, "Actions")).toBeVisible();
  await expect(page.getByRole("link", { name: "Biology" })).toHaveCount(0);
  expect(await get(page, "/api/courses")).toEqual([]);
  expect((await page.request.get(course.api)).status()).toBe(404);
});
