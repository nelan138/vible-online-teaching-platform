import { afterEach, expect, it, vi } from "vitest";
import { ApiError } from "../../app/utils/apiClient";

afterEach(() => { vi.unstubAllGlobals(); });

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
