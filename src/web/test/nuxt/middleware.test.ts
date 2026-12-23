import { afterEach, expect, it, vi } from "vitest";
import { ApiError } from "../../app/utils/apiClient";

afterEach(() => { vi.unstubAllGlobals(); });

it.each([
  { signedIn: false, destination: "/account/login" },
  { signedIn: true, destination: "/user/dashboard" },
])("routes / to $destination once the session is known", async ({ signedIn, destination }) => {
  const api = vi.fn();
  if (signedIn) api.mockResolvedValue({ id: "student", role: "student" });
  else api.mockRejectedValue(new ApiError("Signed out", 401, undefined, undefined));
  const navigate = vi.fn((path: string) => path);
  const hooks = new Map<string, () => void>();
  const app = {
    $api: api,
    $refreshSession: async () => false,
    isHydrating: true,
    hooks: { hookOnce: (event: string, fn: () => void) => hooks.set(event, fn) },
  };
  vi.stubGlobal("ApiError", ApiError);
  vi.stubGlobal("defineNuxtRouteMiddleware", (fn: unknown) => fn);
  vi.stubGlobal("useNuxtApp", () => app);
  vi.stubGlobal("useState", (_key: string, init: () => unknown) => ({ value: init() }));
  vi.stubGlobal("navigateTo", navigate);
  const { default: middleware } = await import("../../app/middleware/auth.global");
  const run = middleware as (to: { path: string; meta: object }) => Promise<unknown>;

  await run({ path: "/", meta: {} });
  expect(navigate).not.toHaveBeenCalled();
  await hooks.get("app:mounted")?.();
  expect(navigate).toHaveBeenCalledWith(destination, { replace: true });

  app.isHydrating = false;
  await expect(run({ path: "/", meta: {} })).resolves.toBe(destination);
});

it("keeps the invitation in the login redirect for signed-out students", async () => {
  vi.stubGlobal("ApiError", ApiError);
  vi.stubGlobal("defineNuxtRouteMiddleware", (fn: unknown) => fn);
  vi.stubGlobal("useNuxtApp", () => ({
    $api: vi.fn().mockRejectedValue(new ApiError("Expired", 401, undefined, undefined)),
    $refreshSession: vi.fn().mockResolvedValue(false),
  }));
  vi.stubGlobal("useState", () => ({ value: null }));
  const navigate = vi.fn();
  vi.stubGlobal("navigateTo", navigate);
  const { default: middleware } = await import("../../app/middleware/auth.global");
  const run = middleware as (to: { path: string; fullPath: string }) => Promise<void>;
  const fullPath = "/user/courses?invite=ABCD1234";
  await run({ path: "/user/courses", fullPath });
  expect(navigate).toHaveBeenCalledWith({ path: "/account/login", query: { redirect: fullPath } });
});

it("keeps public forms usable when the background refresh fails, but surfaces errors on private routes", async () => {
  const refresh = vi.fn().mockRejectedValue(new Error("Offline"));
  const api = vi.fn().mockRejectedValue(new ApiError("Expired", 401, undefined, undefined));
  vi.stubGlobal("ApiError", ApiError);
  vi.stubGlobal("defineNuxtRouteMiddleware", (fn: unknown) => fn);
  vi.stubGlobal("useNuxtApp", () => ({ $api: api, $refreshSession: refresh }));
  vi.stubGlobal("useState", () => ({ value: null }));
  const { default: middleware } = await import("../../app/middleware/auth.global");
  const run = middleware as (to: { path: string }) => Promise<void>;
  await expect(run({ path: "/account/login" })).resolves.toBeUndefined();
  await expect(run({ path: "/user/dashboard" })).rejects.toThrow("Offline");
  expect(refresh).toHaveBeenCalledTimes(2);
});
