import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, defineStore, setActivePinia } from "pinia";
import { ApiError } from "../../app/utils/apiClient";

const api = vi.fn();
beforeEach(() => {
  setActivePinia(createPinia());
  vi.stubGlobal("defineStore", defineStore);
  vi.stubGlobal("useApi", () => api);
  vi.stubGlobal("ApiError", ApiError);
  api.mockReset();
});
afterEach(() => { vi.unstubAllGlobals(); });

describe("course navigation", () => {
  it("loads participants separately and discards stale rosters when switching courses", async () => {
    const { useCourseEnrollmentsStore } = await import("../../app/stores/courseEnrollments");
    const store = useCourseEnrollmentsStore();
    const first = Promise.withResolvers<unknown>();
    const peer = { studentId: "peer", studentName: "Classmate" };
    api.mockResolvedValueOnce([{ courseId: "a", studentEmail: "student@example.com" }])
      .mockReturnValueOnce(first.promise).mockResolvedValueOnce([peer]);
    await store.load("a");
    const stale = store.loadParticipants("b");
    expect(store.enrollments).toEqual([]);
    await store.loadParticipants("c");
    expect(api).toHaveBeenLastCalledWith("/api/courses/c/participants");
    first.resolve([]);
    await stale;
    expect(store.participants).toEqual([peer]);
  });

  it("ignores a late failure after the next course loads", async () => {
    const { useCourseDetailsStore } = await import("../../app/stores/courseDetails");
    const store = useCourseDetailsStore();
    const first = Promise.withResolvers<unknown>();
    api.mockReturnValueOnce(first.promise).mockResolvedValueOnce({ id: "b" });
    const old = store.load("a");
    await store.load("b");
    first.reject(new ApiError("Unavailable", 403, undefined, undefined));
    await old;
    expect(store.course?.id).toBe("b");
  });

  it("cannot display the previous roster during a switch or after a failed load", async () => {
    const { useCourseEnrollmentsStore } = await import("../../app/stores/courseEnrollments");
    const store = useCourseEnrollmentsStore();
    api.mockResolvedValueOnce([{ courseId: "a" }]).mockRejectedValueOnce(new Error("Offline"));
    await store.load("a");
    const next = store.load("b");
    expect(store.enrollments).toEqual([]);
    await expect(next).rejects.toThrow("Offline");
    expect(store.enrollments).toEqual([]);
  });

  it("updates only the reviewed row without a second fallible request", async () => {
    const { useCourseEnrollmentsStore } = await import("../../app/stores/courseEnrollments");
    const store = useCourseEnrollmentsStore();
    const student = { courseId: "a", studentId: "s", status: "pending" };
    const other = { ...student, studentId: "other" };
    const result = { ...student, status: "approved" };
    api.mockResolvedValueOnce([student, other]).mockResolvedValueOnce(result);
    await store.load("a");
    await store.approve("a", "s");
    expect(store.enrollments).toEqual([result, other]);
    expect(api).toHaveBeenCalledTimes(2);
  });

  it("keeps the latest forum even when the first response arrives last", async () => {
    const { useCourseDiscussionStore } = await import("../../app/stores/courseDiscussion");
    const store = useCourseDiscussionStore();
    const first = Promise.withResolvers<unknown>();
    api.mockReturnValueOnce(first.promise).mockResolvedValueOnce([{ courseId: "b" }]);
    const old = store.load("a");
    await store.load("b");
    first.resolve([{ courseId: "a" }]);
    await old;
    expect(store.posts).toEqual([{ courseId: "b" }]);
  });

  it("refuses a grading URL with an assignment from another course", async () => {
    const { useAssignmentSubmissionsStore } = await import("../../app/stores/assignmentSubmissions");
    const store = useAssignmentSubmissionsStore();
    api.mockResolvedValueOnce({ assignment: { id: "x", courseId: "b" }, submissions: [{ id: "s" }] });
    await expect(store.load({ courseId: "a", assignmentId: "x" })).rejects.toThrow();
    expect(store.submissions).toEqual([]);
  });

  it("keeps successful removals when a later attachment fails", async () => {
    const { useCourseContentsStore } = await import("../../app/stores/courseContents");
    const store = useCourseContentsStore();
    api.mockResolvedValueOnce([{ id: "item", courseId: "a", files: [{ id: "1" }, { id: "2" }] }])
      .mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("Offline"));
    await store.load("a");
    await expect(store.removeAttachments("item", ["1", "2"])).rejects.toThrow("Offline");
    expect(store.contents[0]?.files).toEqual([{ id: "2" }]);
  });
});

describe("course files", () => {
  it.each([true, false])("saves only the changed late setting (%s) and updates the card", async (allowLate) => {
    const { useCourseAssignmentsStore } = await import("../../app/stores/courseAssignments");
    const store = useCourseAssignmentsStore();
    const assignment = { id: "a1", courseId: "a", allowLate: !allowLate };
    api.mockResolvedValueOnce([assignment]).mockResolvedValueOnce({ ...assignment, allowLate });
    await store.load("a");
    await store.update("a1", { allowLate });
    expect(api).toHaveBeenLastCalledWith("/api/courses/a/assignments/a1", { method: "PATCH", body: { allowLate } });
    expect(store.assignments[0]?.allowLate).toBe(allowLate);
  });

  it("uploads the selected files first and sends the IDs and normalized date to the assignment endpoint", async () => {
    const { useCourseAssignmentsStore } = await import("../../app/stores/courseAssignments");
    const store = useCourseAssignmentsStore();
    const upload = vi.fn().mockResolvedValue(["file-1"]);
    vi.stubGlobal("uploadCourseFiles", upload);
    const files = [new File(["example"], "example.pdf")];
    api.mockResolvedValueOnce([]).mockResolvedValueOnce({ id: "assignment", courseId: "a" });
    await store.load("a");
    await store.add({ courseId: "a", name: "Report", description: "", dueDate: "2027-03-01T12:00:00+07:00", allowLate: false, files });
    expect(upload).toHaveBeenCalledWith("a", files);
    expect(api).toHaveBeenLastCalledWith("/api/courses/a/assignments", {
      method: "POST",
      body: { name: "Report", description: "", dueDate: "2027-03-01T05:00:00.000Z", allowLate: false, attachmentIds: ["file-1"] },
    });
    expect(store.assignments[0]?.id).toBe("assignment");
  });

  it("does not delete a file from the newly selected course if a previous removal finishes late", async () => {
    const { useCourseAssignmentsStore } = await import("../../app/stores/courseAssignments");
    const store = useCourseAssignmentsStore();
    const deletion = Promise.withResolvers<void>();
    api.mockResolvedValueOnce([{ id: "a1", courseId: "a", files: [{ id: "file" }] }])
      .mockReturnValueOnce(deletion.promise)
      .mockResolvedValueOnce([{ id: "b1", courseId: "b", files: [] }]);
    await store.load("a");
    const old = store.removeAttachments("a1", ["file"]);
    await store.load("b");
    deletion.resolve();
    await old;
    expect(store.courseId).toBe("b");
    expect(store.assignments[0]?.id).toBe("b1");
    expect(api).toHaveBeenCalledTimes(3);
  });
});
