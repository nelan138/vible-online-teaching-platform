import { vi } from "vitest";
import type { R2Like } from "../server/utils/upload";

/** Fake bucket that drains the stream like the real binding does. */
export function fakeR2() {
  const stored = new Map<string, { bytes: Uint8Array; contentType?: string }>();
  const r2 = {
    put: vi.fn(async (key: string, value: ReadableStream<Uint8Array> | ArrayBuffer, options?: { httpMetadata?: { contentType?: string } }) => {
      const parts: Uint8Array[] = [];
      if (value instanceof ArrayBuffer) parts.push(new Uint8Array(value));
      else for await (const chunk of value as unknown as AsyncIterable<Uint8Array>) parts.push(chunk);
      const total = parts.reduce((n, p) => n + p.byteLength, 0);
      const bytes = new Uint8Array(total);
      let o = 0;
      for (const p of parts) {
        bytes.set(p, o);
        o += p.byteLength;
      }
      stored.set(key, { bytes, contentType: options?.httpMetadata?.contentType });
    }),
    delete: vi.fn(async (key: string) => void stored.delete(key)),
  };
  return { r2: r2 as R2Like & typeof r2, stored };
}
