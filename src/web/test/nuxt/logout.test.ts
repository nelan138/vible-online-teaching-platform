import { afterEach, expect, it, vi } from "vitest";
import { useAuth } from "../../app/composables/useAuth";

afterEach(() => { vi.unstubAllGlobals(); });

it("keeps a failed sign-out visible and starts a fresh app only after successful sign-out", async () => {
  const state = { value: { id: "old" } };
  const api = vi.fn().mockRejectedValueOnce(new Error("Offline")).mockResolvedValueOnce(undefined);
  const navigate = vi.fn();
  vi.stubGlobal("useState", () => state);
  vi.stubGlobal("useApi", () => api);
  vi.stubGlobal("navigateTo", navigate);
  const { logout } = useAuth();
  await expect(logout()).rejects.toThrow("Offline");
  expect(state.value).toEqual({ id: "old" });
  expect(navigate).not.toHaveBeenCalled();
  await logout();
  expect(state.value).toBeNull();
  expect(navigate).toHaveBeenCalledWith("/account/login", { external: true, replace: true });
});
