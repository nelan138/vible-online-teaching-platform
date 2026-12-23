import type { Page } from "@playwright/test";
import { button, email, expect, get, password, test } from "./fixtures";

async function credentials(page: Page, route: "register" | "login", address: string, secret = password) {
  await page.goto(`/account/${route}?redirect=/user/courses`);
  // The session response can arrive before Vue binds the inputs. The toast region mounts on the client.
  await expect(page.getByRole("region", { name: /Notifications/ })).toBeAttached();
  await page.getByLabel("Email").fill(address);
  await page.getByLabel("Password").fill(secret);
}

async function dashboard(page: Page, address: string, role: string) {
  await expect(page.getByRole("heading", { name: "My Courses" })).toBeVisible();
  expect(await get(page, "/api/auth/me")).toMatchObject({ email: address, role });
}

for (const role of ["Student", "Teacher"]) {
  test(`TC-01 registers a new ${role}`, async ({ page }) => {
    const address = email();
    await credentials(page, "register", address);
    await page.getByRole("radio", { name: role }).click();
    await button(page, "Register").click();
    await dashboard(page, address, role.toLowerCase());
  });
}

test("TC-01 duplicate registration preserves the original account", async ({ page, register }) => {
  const original = await register("student");
  await credentials(page, "register", original.email);
  await page.getByRole("radio", { name: "Teacher" }).click();
  await button(page, "Register").click();
  await expect(page.getByText("An account with this email already exists.")).toBeVisible();
  expect((await page.request.get("/api/auth/me")).status()).toBe(401);
  expect(await get(original.page, "/api/auth/me")).toMatchObject({ id: original.id, role: "student" });
});

test("TC-01 rejects an email without @ before creating an account", async ({ page }) => {
  await credentials(page, "register", "missing-at.example.test");
  const requests: string[] = [];
  page.on("request", request => {
    if (request.url().endsWith("/api/auth/register")) requests.push(request.url());
  });
  await button(page, "Register").click();
  await expect(page.locator("input[type=email]:invalid")).toBeFocused();
  expect(requests).toHaveLength(0);
  expect((await page.request.get("/api/auth/me")).status()).toBe(401);
});

test("TC-02 correct credentials open My Courses in a fresh session", async ({ page, register }) => {
  const student = await register("student");
  await credentials(page, "login", student.email);
  await button(page, "Log in").click();
  await dashboard(page, student.email, "student");
});

test("TC-02 wrong password leaves My Courses protected", async ({ page, register }) => {
  const student = await register("student");
  await credentials(page, "login", student.email, "wrong-password");
  await button(page, "Log in").click();
  await expect(page.getByText("Email or password is incorrect.")).toBeVisible();
  expect((await page.request.get("/api/auth/me")).status()).toBe(401);
  await page.goto("/user/courses");
  await expect(page).toHaveURL(/\/account\/login\?/);
  await expect(page.getByRole("heading", { name: "My Courses" })).toHaveCount(0);
});
