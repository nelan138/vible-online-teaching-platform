import { describe, expect, it } from "vitest";
import { csrfViolation } from "../server/utils/csrf";

const APP = "https://vible.edu";
const lookup = (h: Record<string, string>) => (name: string) => h[name.toLowerCase()];
const without = (o: Record<string, string>, k: string) =>
  Object.fromEntries(Object.entries(o).filter(([key]) => key !== k));
const ok = { "x-requested-with": "XMLHttpRequest", origin: APP, "sec-fetch-site": "same-origin" };

describe("csrfViolation (ADR-003 section 3)", () => {
  it("ignores safe methods", () => {
    for (const m of ["GET", "HEAD", "OPTIONS"]) expect(csrfViolation(m, lookup({}), APP)).toBeNull();
  });

  it("passes a well-formed same-origin unsafe request", () => {
    for (const m of ["POST", "PUT", "PATCH", "DELETE"]) {
      expect(csrfViolation(m, lookup(ok), APP)).toBeNull();
    }
  });

  it("requires the custom header", () => {
    expect(csrfViolation("POST", lookup({ ...ok, "x-requested-with": "" }), APP)).toBe("missing custom header");
    expect(csrfViolation("POST", lookup(without(ok, "x-requested-with")), APP)).toBe("missing custom header");
    expect(csrfViolation("POST", lookup({ ...ok, "x-requested-with": "fetch" }), APP)).toBe("missing custom header");
  });

  it("rejects any Sec-Fetch-Site other than same-origin", () => {
    for (const v of ["same-site", "cross-site", "none"]) {
      expect(csrfViolation("POST", lookup({ ...ok, "sec-fetch-site": v }), APP)).toBe("sec-fetch-site");
    }
  });

  it("accepts a request without Sec-Fetch-Site (older browsers)", () => {
    expect(csrfViolation("POST", lookup(without(ok, "sec-fetch-site")), APP)).toBeNull();
  });

  it("rejects a foreign or sibling-subdomain Origin", () => {
    for (const o of ["https://evil.test", "https://sub.vible.edu", "http://vible.edu", "null"]) {
      expect(csrfViolation("POST", lookup({ ...ok, origin: o }), APP)).toBe("origin");
    }
  });

  it("falls back to the Referer origin when Origin is missing", () => {
    const base = { "x-requested-with": "XMLHttpRequest" };
    expect(csrfViolation("POST", lookup({ ...base, referer: `${APP}/courses/1` }), APP)).toBeNull();
    expect(csrfViolation("POST", lookup({ ...base, referer: "https://evil.test/x" }), APP)).toBe("referer");
    expect(csrfViolation("POST", lookup({ ...base, referer: "not a url" }), APP)).toBe("referer");
  });

  it("rejects when both Origin and Referer are missing", () => {
    expect(csrfViolation("POST", lookup({ "x-requested-with": "XMLHttpRequest" }), APP)).toBe("referer");
  });
});
