import type { Page } from "@playwright/test";
import { action, button, checkFile, createCourse, enroll, expect, get, headers, material, test } from "./fixtures";

for (const route of ["code", "link", "invalid"]) {
  test(`TC-06 request enrollment by ${route}`, async ({ register }) => {
    const course = await createCourse(await register("teacher"));
    const { page, id } = await register("student");
    const dialog = page.getByRole("dialog");
    const code = dialog.getByLabel("Invite code");
    if (route === "link") {
      const owner = course.owner.page;
      // Capture the exact link supplied to the clipboard, including on non-secure test hosts.
      await owner.addInitScript(() => {
        Object.defineProperty(navigator, "clipboard", {
          value: { writeText: async (value: string) => { document.documentElement.dataset.invite = value; } },
        });
      });
      await owner.goto(course.url);
      await button(owner, "Copy invite link").click();
      const link = new URL("/user/courses", owner.url());
      link.searchParams.set("invite", course.inviteCode);
      await expect(owner.locator("html")).toHaveAttribute("data-invite", link.href);
      await page.goto(link.href);
      await expect(code).toHaveValue(course.inviteCode);
    } else {
      await page.goto("/user/courses");
      await action(page, "Join course");
      await code.fill(route === "invalid" ? "00000000" : course.inviteCode);
    }
    await button(page, "Request to join").click();
    if (route === "invalid") {
      await expect(dialog.getByText("Course for this invite code not found.")).toBeVisible();
      expect(await get(page, "/api/enrollments")).toEqual([]);
    } else {
      await expect(dialog).toBeHidden();
      await expect(page.getByText("pending", { exact: true })).toBeVisible();
      const retry = await page.request.post("/api/enrollments", {
        headers: headers(page), data: { inviteCode: course.inviteCode },
      });
      expect(retry.status()).toBe(409);
      expect(await get(page, "/api/enrollments")).toEqual([
        expect.objectContaining({ status: "pending", courseId: course.id, studentId: id }),
      ]);
    }
    expect((await page.request.get(course.api)).status()).toBe(403);
    expect(await get(course.owner.page, course.api + "/enrollments")).toHaveLength(route === "invalid" ? 0 : 1);
  });
}

async function decision(page: Page, email: string, action: "Approve" | "Reject" | "Remove") {
  const row = page.getByRole("row").filter({ hasText: email });
  await row.getByRole("button", { name: /Actions for/ }).click();
  await page.getByRole("menuitem", { name: action, exact: true }).click();
  if (action === "Remove") await expect(row).toHaveCount(0);
  else await expect(row).toContainText(action === "Approve" ? "approved" : "rejected");
}

test("TC-07 approve one student and reject another, without duplicate memberships", async ({ register }) => {
  const owner = await register("teacher");
  const first = await register("student");
  const second = await register("student");
  const course = await createCourse(owner);
  const path = await material(course);
  await enroll(course, first, "pending");
  await enroll(course, second, "pending");
  await owner.page.goto(course.url + "/roster");
  await decision(owner.page, first.email, "Approve");
  await decision(owner.page, second.email, "Reject");
  await checkFile(first.page, path, [200]);
  await checkFile(second.page, path, [403]);
  const retry = await first.page.request.post("/api/enrollments", {
    headers: headers(first.page), data: { inviteCode: course.inviteCode },
  });
  expect(retry.status()).toBe(409);
  const roster = await get(owner.page, course.api + "/enrollments");
  expect(roster).toHaveLength(2);
  expect(roster).toEqual(expect.arrayContaining([
    expect.objectContaining({ studentId: first.id, status: "approved" }),
    expect.objectContaining({ studentId: second.id, status: "rejected" }),
  ]));
});

test("TC-08 removal immediately revokes the same student's saved URL", async ({ register }) => {
  const owner = await register("teacher");
  const student = await register("student");
  const course = await createCourse(owner);
  await enroll(course, student);
  const path = await material(course);
  await checkFile(student.page, path, [200]);
  await owner.page.goto(course.url + "/roster");
  await decision(owner.page, student.email, "Remove");
  await owner.page.reload();
  expect(await get(owner.page, course.api + "/enrollments")).toEqual([]);
  await expect(owner.page.getByText(student.email)).toHaveCount(0);
  await checkFile(student.page, path, [403, 404]);
  expect((await student.page.request.get(course.api)).status()).toBe(403);
});
