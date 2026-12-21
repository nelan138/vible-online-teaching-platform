import { createPinia, defineStore, setActivePinia } from "pinia";
import { afterEach, expect, it, vi } from "vitest";
import { uploadFile } from "../../app/composables/useApi";
import { useFileDownload } from "../../app/composables/useFileDownload";
import { createApiClient } from "../../app/utils/apiClient";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it.each([
  ["", "application/pdf"],
  ["application/octet-stream", "application/pdf"],
  ["image/jpeg", "image/jpeg"],
])("uses known extensions only when the browser has no specific type (%s)", async (type, expected) => {
  const api = vi.fn();
  vi.stubGlobal("useNuxtApp", () => ({ $api: api }));
  const file = new File(["%PDF-"], "Bài giảng.PDF", { type });
  await uploadFile("/upload", file);
  expect(api).toHaveBeenCalledWith("/upload", {
    method: "PUT", body: file,
    headers: { "Content-Type": expected, "X-File-Name": encodeURIComponent(file.name) },
  });
});

it("refreshes before a download, prevents duplicate clicks and reports missing files", async () => {
  vi.useFakeTimers();
  setActivePinia(createPinia());
  vi.stubGlobal("defineStore", defineStore);
  const { useCourseDetailsStore } = await import("../../app/stores/courseDetails");
  vi.stubGlobal("useCourseDetailsStore", useCourseDetailsStore);
  const file = {
    id: "a", name: "Bài giảng.pdf", sizeBytes: 5, mimeType: "application/pdf",
    storageKey: "a.bin", uploadedAt: new Date().toISOString(),
  };
  const send = vi.fn()
    .mockRejectedValueOnce({ statusCode: 401 })
    .mockResolvedValueOnce({ user: { id: "student" } })
    .mockResolvedValueOnce(new Blob(["%PDF-"]))
    .mockRejectedValueOnce({ statusCode: 404, data: { message: "File missing" } });
  const { api } = createApiClient(send, vi.fn());
  vi.stubGlobal("useApi", () => api);
  const add = vi.fn();
  vi.stubGlobal("useToast", () => ({ add }));
  const link = { click: vi.fn(), href: "", download: "" };
  vi.stubGlobal("document", { createElement: () => link });
  const release = vi.spyOn(URL, "revokeObjectURL");
  const { download, downloading } = useFileDownload();
  await Promise.all([download(file), download(file)]);
  expect(send.mock.calls.map(([url]) => url)).toEqual(["/api/attachments/a", "/api/auth/refresh", "/api/attachments/a"]);
  expect(link.click).toHaveBeenCalledOnce();
  expect(link.download).toBe(file.name);
  expect(add).not.toHaveBeenCalled();
  vi.runAllTimers();
  expect(release).toHaveBeenCalledWith(link.href);
  await download(file);
  expect(add).toHaveBeenCalledWith(expect.objectContaining({ description: "File missing" }));
  expect(link.click).toHaveBeenCalledOnce();
  expect(downloading.size).toBe(0);
});
