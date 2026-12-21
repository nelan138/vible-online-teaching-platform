import { describe, expect, it } from "vitest";
import { passwordSchema } from "#shared/schemas";
import { BCRYPT_COST, hashPassword, verifyPassword } from "../server/utils/password";

describe("password hashing (NFR-07)", () => {
  it("enforces the registration limit in UTF-8 bytes", () => {
    const limit = "ế".repeat(24);
    expect(passwordSchema.safeParse(limit).success).toBe(true);
    expect(passwordSchema.safeParse(limit + "a").success).toBe(false);
  });

  it("uses bcrypt at cost >= 12 and never stores the plaintext", async () => {
    const hash = await hashPassword("correct horse battery");
    expect(BCRYPT_COST).toBeGreaterThanOrEqual(12);
    expect(hash).toMatch(/^\$2[aby]\$12\$/);
    expect(hash).not.toContain("correct horse");
  });

  it("verifies the right password and rejects a wrong one", async () => {
    const hash = await hashPassword("correct horse battery");
    expect(await verifyPassword("correct horse battery", hash)).toBe(true);
    expect(await verifyPassword("wrong password", hash)).toBe(false);
  });

  it("rejects when there is no account, after doing the same work", async () => {
    expect(await verifyPassword("anything", null)).toBe(false);
  });
});
