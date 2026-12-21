import { describe, expect, it, vi } from "vitest";
import { ApiError, createApiClient, toApiError } from "../app/utils/apiClient";

/** What ofetch throws for an error response. */
function fetchError(statusCode: number, code?: string, message = "nope") {
  return { statusCode, message: "[GET] failed", data: { statusCode, message, data: code ? { code } : undefined } };
}

const ok = { user: { id: "u1" } };

describe("toApiError", () => {
  it("reads the server message, status and code instead of the ofetch text", () => {
    const e = toApiError(fetchError(409, "EMAIL_TAKEN", "Email already registered."));
    expect(e).toBeInstanceOf(ApiError);
    expect(e).toMatchObject({ message: "Email already registered.", statusCode: 409, code: "EMAIL_TAKEN" });
  });

  it("copes with a network failure", () => {
    expect(toApiError(new TypeError("Failed to fetch"))).toMatchObject({ message: "Failed to fetch", statusCode: 0 });
  });
});

describe("createApiClient", () => {
  it("returns the response without refreshing when the request succeeds", async () => {
    const fetcher = vi.fn().mockResolvedValue({ n: 1 });
    const { api } = createApiClient(fetcher, vi.fn());
    expect(await api("/api/courses")).toEqual({ n: 1 });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("refreshes once, then retries the original request once", async () => {
    let session = false;
    const fetcher = vi.fn(async (url: string) => {
      if (url === "/api/auth/refresh") {
        session = true;
        return ok;
      }
      if (!session) throw fetchError(401, "UNAUTHENTICATED");
      return ["course"];
    });
    const onUser = vi.fn();
    const { api } = createApiClient(fetcher as never, onUser);
    expect(await api("/api/courses")).toEqual(["course"]);
    expect(fetcher.mock.calls.map(([u]) => u)).toEqual(["/api/courses", "/api/auth/refresh", "/api/courses"]);
    expect(onUser).toHaveBeenCalledWith(ok.user);
  });

  it("coalesces simultaneous 401s into one refresh per tab", async () => {
    let session = false;
    let refreshes = 0;
    const fetcher = vi.fn(async (url: string) => {
      if (url === "/api/auth/refresh") {
        refreshes++;
        await new Promise((r) => setTimeout(r, 20));
        session = true;
        return ok;
      }
      if (!session) throw fetchError(401);
      return url;
    });
    const { api } = createApiClient(fetcher as never, vi.fn());
    const results = await Promise.all([api("/api/a"), api("/api/b"), api("/api/c"), api("/api/d")]);
    expect(results).toEqual(["/api/a", "/api/b", "/api/c", "/api/d"]);
    expect(refreshes).toBe(1);
  });

  it("retries the refresh once on REFRESH_RACE (another tab won)", async () => {
    let refreshCalls = 0;
    let session = false;
    const fetcher = vi.fn(async (url: string) => {
      if (url === "/api/auth/refresh") {
        if (++refreshCalls === 1) throw fetchError(401, "REFRESH_RACE");
        session = true;
        return ok;
      }
      if (!session) throw fetchError(401);
      return "data";
    });
    const { api } = createApiClient(fetcher as never, vi.fn());
    expect(await api("/api/courses")).toBe("data");
    expect(refreshCalls).toBe(2);
  });

  it("gives up after a second REFRESH_RACE and clears the user", async () => {
    const fetcher = vi.fn(async (url: string) => {
      throw url === "/api/auth/refresh" ? fetchError(401, "REFRESH_RACE") : fetchError(401, "UNAUTHENTICATED", "Sign in.");
    });
    const onUser = vi.fn();
    const { api } = createApiClient(fetcher as never, onUser);
    await expect(api("/api/courses")).rejects.toMatchObject({ statusCode: 401 });
    expect(fetcher.mock.calls.filter(([u]) => u === "/api/auth/refresh")).toHaveLength(2);
    expect(onUser).toHaveBeenLastCalledWith(null);
  });

  it("surfaces the original 401 when the refresh is refused, without a loop", async () => {
    const fetcher = vi.fn(async (url: string) => {
      throw fetchError(401, url === "/api/auth/refresh" ? "SESSION_REVOKED" : "UNAUTHENTICATED");
    });
    const { api } = createApiClient(fetcher as never, vi.fn());
    await expect(api("/api/courses")).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("does not refresh for SESSION_REVOKED, auth routes, or non-401 errors", async () => {
    const revoked = vi.fn().mockRejectedValue(fetchError(401, "SESSION_REVOKED"));
    await expect(createApiClient(revoked, vi.fn()).api("/api/courses")).rejects.toBeInstanceOf(ApiError);
    expect(revoked).toHaveBeenCalledTimes(1);

    const login = vi.fn().mockRejectedValue(fetchError(401, "UNAUTHENTICATED", "Wrong email or password."));
    await expect(createApiClient(login, vi.fn()).api("/api/auth/login", { method: "POST" })).rejects.toMatchObject({
      message: "Wrong email or password.",
    });
    expect(login).toHaveBeenCalledTimes(1);

    const forbidden = vi.fn().mockRejectedValue(fetchError(403, "FORBIDDEN"));
    await expect(createApiClient(forbidden, vi.fn()).api("/api/courses")).rejects.toMatchObject({ statusCode: 403 });
    expect(forbidden).toHaveBeenCalledTimes(1);
  });

  it("clears the current user when a protected request is revoked", async () => {
    const onUser = vi.fn();
    const fetcher = vi.fn().mockRejectedValue(fetchError(401, "SESSION_REVOKED"));
    await expect(createApiClient(fetcher, onUser).api("/api/courses")).rejects.toMatchObject({ statusCode: 401 });
    expect(onUser).toHaveBeenCalledWith(null);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("does not replay writes across account switches", async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(fetchError(401)).mockResolvedValueOnce(ok);
    const { api } = createApiClient(fetcher, () => false);
    await expect(api("/api/courses", { method: "POST" })).rejects.toMatchObject({ statusCode: 401 });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("preserves the current user when refresh fails temporarily", async () => {
    const onUser = vi.fn();
    const fetcher = vi.fn().mockRejectedValueOnce(fetchError(401)).mockRejectedValueOnce(fetchError(503));
    await expect(createApiClient(fetcher, onUser).api("/api/courses")).rejects.toMatchObject({ statusCode: 503 });
    expect(onUser).not.toHaveBeenCalled();
  });

  it("clears the session when the retried request also returns 401", async () => {
    const onUser = vi.fn();
    const fetcher = vi.fn().mockRejectedValueOnce(fetchError(401)).mockResolvedValueOnce(ok).mockRejectedValueOnce(fetchError(401));
    await expect(createApiClient(fetcher, onUser).api("/api/courses")).rejects.toMatchObject({ statusCode: 401 });
    expect(onUser).toHaveBeenLastCalledWith(null);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
});
