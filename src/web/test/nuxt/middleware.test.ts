import { afterEach, expect, it, vi } from "vitest";
import { ApiError } from "../../app/utils/apiClient";

afterEach(() => { vi.unstubAllGlobals(); });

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
