import bcrypt from "bcryptjs";

/** NFR-07 / ADR-003 section 6: bcrypt cost must be at least 12. */
export const BCRYPT_COST = 12;

// A valid hash of a throwaway password. Comparing against it when the email
// is unknown keeps login timing the same for known and unknown accounts.
const DUMMY_HASH = "$2b$12$Hu2ZpO3cBEnbd4DzfDF9zu8UGECkmHaPrXBk4qZXkETncz7mUV02K";

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}

/** Pass `null` when no account matched; it still spends the hashing time. */
export async function verifyPassword(password: string, hash: string | null): Promise<boolean> {
  const ok = await bcrypt.compare(password, hash ?? DUMMY_HASH);
  return hash !== null && ok;
}
