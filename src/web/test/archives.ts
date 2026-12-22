import { zipSync } from "fflate";

// STORE keeps each payload byte, so boundary tests use real archives of an exact length.
function archive(payload: Uint8Array) {
  return Buffer.from(zipSync({ "work.txt": payload }, { level: 0, mtime: new Date(2026, 0, 1) }));
}

export const zip = (text: string) => archive(Buffer.from(text));

export function sizedZip(size: number) {
  if (size === 0) return Buffer.alloc(0);
  const overhead = zip("").length;
  return archive(Buffer.alloc(size - overhead, 0x41));
}
