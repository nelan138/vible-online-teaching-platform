import { describe, expect, it } from "vitest";
import { safeRedirect } from "../app/utils/redirect";

describe("safeRedirect (open-redirect guard for /login?redirect=)", () => {
  it("keeps same-origin relative paths", () => {
    expect(safeRedirect("/courses/abc?x=1#top")).toBe("/courses/abc?x=1#top");
    expect(safeRedirect("/user/courses")).toBe("/user/courses");
  });

  it.each(["/account/login", "/account/register?redirect=/account/login", "/user/../account/login", "/\t/host", "//evil.test", "/\\evil.test", "https://evil.test", "javascript:alert(1)", "courses", "", undefined, null, ["/a"], 5])(
    "falls back to the dashboard for %j",
    (value) => {
      expect(safeRedirect(value)).toBe("/user/dashboard");
    },
  );
});
