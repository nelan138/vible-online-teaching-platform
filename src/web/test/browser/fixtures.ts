import { expect, test as base, type BrowserContext, type Page } from "@playwright/test";
import { zip } from "../archives";

export { expect };
export const password = "PA4-test-password";
export const email = () => `case-${crypto.randomUUID()}@example.test`;
export const lesson = { name: "lesson.zip", mimeType: "application/zip", buffer: zip("Week 1 material") };
export const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
export const deadline = () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10) + "T12:00:00.000Z";

type Actor = { page: Page; email: string; id: string };
type Course = { owner: Actor; url: string; api: string; inviteCode: string; id: string };
type Register = (role: "student" | "teacher") => Promise<Actor>;

// Setup requests share the page's own cookie jar. No session is reused by a second actor.
export function headers(page: Page) {
  return {
    Origin: new URL(page.url() === "about:blank" ? process.env.E2E_BASE_URL ?? "http://localhost:3000" : page.url()).origin,
    "X-Requested-With": "XMLHttpRequest",
  };
}

export const test = base.extend<{ register: Register }>({
  register: async ({ browser, baseURL, viewport }, use) => {
    const contexts: BrowserContext[] = [];
    try {
      await use(async role => {
        const context = await browser.newContext({ baseURL, viewport, timezoneId: "UTC" });
        contexts.push(context);
        const page = await context.newPage();
        const address = email();
        const response = await page.request.post("/api/auth/register", {
          headers: headers(page), data: { email: address, password, role },
        });
        expect(response.status()).toBe(201);
        return { page, email: address, id: (await response.json()).user.id };
      });
    } finally {
      await Promise.all(contexts.map(context => context.close()));
    }
  },
});

export async function get(page: Page, path: string) {
  const response = await page.request.get(path);
  expect(response.status(), path).toBe(200);
  return response.json();
}

export async function createCourse(owner: Actor, name = "Biology"): Promise<Course> {
  const { page } = owner;
  const response = await page.request.post("/api/courses", { headers: headers(page), data: { name } });
  expect(response.status()).toBe(201);
  const { id, inviteCode } = await response.json();
  return { owner, id, inviteCode, api: `/api/courses/${id}`, url: `/courses/${id}` };
}

export async function enroll(course: Course, student: Actor, status: "pending" | "approved" = "approved") {
  const { page } = student;
  const request = await page.request.post("/api/enrollments", {
    headers: headers(page), data: { inviteCode: course.inviteCode },
  });
  expect(request.status()).toBe(201);
  if (status === "pending") return;
  const owner = course.owner.page;
  const decision = await owner.request.patch(`${course.api}/enrollments/${student.id}`, {
    headers: headers(owner), data: { status },
  });
  expect(decision.status()).toBe(200);
}

export async function uploadLesson(course: Course) {
  const { page } = course.owner;
  const file = await page.request.put(course.api + "/attachments", {
    headers: { ...headers(page), "Content-Type": lesson.mimeType, "X-File-Name": lesson.name },
    data: lesson.buffer,
  });
  expect(file.status()).toBe(201);
  return (await file.json()).id as string;
}

export async function material(course: Course) {
  const { page } = course.owner;
  const id = await uploadLesson(course);
  const published = await page.request.post(course.api + "/contents", {
    headers: headers(page), data: { name: "Week 1", attachmentIds: [id] },
  });
  expect(published.status()).toBe(201);
  return `/api/attachments/${id}`;
}

export async function checkFile(page: Page, path: string, expected: number[]) {
  const response = await page.request.get(path);
  expect(expected).toContain(response.status());
  if (response.ok()) expect(lesson.buffer.equals(await response.body())).toBe(true);
  else {
    expect(response.headers()["content-disposition"]).toBeUndefined();
    expect((await response.body()).includes("Week 1 material")).toBe(false);
  }
}

export async function action(page: Page, name: string) {
  await button(page, "Actions").click();
  await button(page, name).click();
}
