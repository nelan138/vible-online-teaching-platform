import { describe, expect, it, vi } from "vitest";
import { MAX_UPLOAD_BYTES } from "#shared/upload";
import { conflict } from "../server/utils/errors";
import { UploadError, deleteOnFailure, uploadWriteRejected, uploadToR2, type R2Like } from "../server/utils/upload";

const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const ZIP = [0x50, 0x4b, 0x03, 0x04];
const EXE = [0x4d, 0x5a, 0x90, 0x00]; // MZ

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** A file of `size` bytes that starts with `magic`, delivered in `chunkSize` chunks. */
function file(magic: number[], size: number, chunkSize = 64 * 1024) {
  const bytes = new Uint8Array(size);
  bytes.set(magic.slice(0, size));
  let offset = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset >= size) return controller.close();
      controller.enqueue(bytes.slice(offset, offset + chunkSize));
      offset += chunkSize;
    },
  });
  return { body, bytes };
}

/** Fake bucket that drains the stream like the real binding does. */
function fakeR2() {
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

function headers(size: number, name: string, type: string) {
  return { contentLength: String(size), contentType: type, fileName: encodeURIComponent(name) };
}

async function status(p: Promise<unknown>): Promise<number | undefined> {
  try {
    await p;
  } catch (e) {
    return e instanceof UploadError ? e.status : -1;
  }
  return undefined;
}

describe("uploadToR2 (NFR-08)", () => {
  it.each(["a", "Lesson 1\r\nBài tập\t週末"])("preserves UTF-8 text across single-byte chunks (%s)", async (text) => {
    const { r2, stored } = fakeR2();
    const bytes = new TextEncoder().encode(text);
    const { body } = file([...bytes], bytes.length, 1);
    await uploadToR2(r2, { key: "txt", body, headers: headers(bytes.length, "notes.TXT", "text/plain; charset=UTF-8") });
    expect(stored.get("txt")).toEqual({ bytes, contentType: "text/plain" });
  });

  it.each([[0], [0xff], [0xe2, 0x82]])("rejects binary or incomplete UTF-8 after a valid text prefix (%s)", async (...suffix) => {
    const { r2, stored } = fakeR2();
    const bytes = [...new TextEncoder().encode("Valid prefix"), ...suffix];
    const { body } = file(bytes, bytes.length, 2);
    await expect(uploadToR2(r2, { key: "txt", body, headers: headers(bytes.length, "a.txt", "text/plain") }))
      .rejects.toMatchObject({ status: 415 });
    expect(stored.size).toBe(0);
  });

  it("accepts an allowed file and stores exactly its bytes", async () => {
    const { r2, stored } = fakeR2();
    const f = file(PDF, 5_000);
    const result = await uploadToR2(r2, {
      key: "k1",
      body: f.body,
      headers: headers(5_000, "Report Final.pdf", "application/pdf"),
    });
    expect(result).toMatchObject({ key: "k1", sizeBytes: 5_000, fileName: "Report Final.pdf" });
    expect(stored.get("k1")?.bytes).toEqual(f.bytes);
    expect(stored.get("k1")?.contentType).toBe("application/pdf");
  });

  it("rejects an empty file with 400 and writes nothing", async () => {
    const { r2 } = fakeR2();
    const f = file(PDF, 0);
    expect(
      await status(uploadToR2(r2, { key: "k", body: f.body, headers: headers(0, "a.pdf", "application/pdf") })),
    ).toBe(400);
    expect(r2.put).not.toHaveBeenCalled();
  });

  it("accepts a file of exactly 20 MiB", async () => {
    const { r2, stored } = fakeR2();
    const f = file(PDF, MAX_UPLOAD_BYTES, 1024 * 1024);
    const result = await uploadToR2(r2, {
      key: "big",
      body: f.body,
      headers: headers(MAX_UPLOAD_BYTES, "big.pdf", "application/pdf"),
    });
    expect(result.sizeBytes).toBe(20_971_520);
    expect(stored.get("big")?.bytes.byteLength).toBe(20_971_520);
  });

  it("rejects 20 MiB + 1 byte with 413 before reading the body", async () => {
    const { r2 } = fakeR2();
    const f = file(PDF, 10);
    const cancel = vi.spyOn(f.body, "cancel");
    expect(
      await status(
        uploadToR2(r2, { key: "k", body: f.body, headers: headers(MAX_UPLOAD_BYTES + 1, "a.pdf", "application/pdf") }),
      ),
    ).toBe(413);
    expect(r2.put).not.toHaveBeenCalled();
    expect(cancel).toHaveBeenCalled();
  });

  it("rejects a disallowed type with 415", async () => {
    const { r2 } = fakeR2();
    expect(
      await status(
        uploadToR2(r2, { key: "k", body: file(EXE, 100).body, headers: headers(100, "virus.exe", "application/x-msdownload") }),
      ),
    ).toBe(415);
    expect(r2.put).not.toHaveBeenCalled();
  });

  it("rejects content that does not match the extension with 415", async () => {
    const { r2 } = fakeR2();
    // A .pdf whose bytes are an executable, and a .pdf whose bytes are a PNG.
    for (const magic of [EXE, PNG]) {
      expect(
        await status(
          uploadToR2(r2, { key: "k", body: file(magic, 100).body, headers: headers(100, "doc.pdf", "application/pdf") }),
        ),
      ).toBe(415);
    }
    expect(r2.put).not.toHaveBeenCalled();
  });

  it("rejects a declared MIME type that conflicts with the extension", async () => {
    const { r2 } = fakeR2();
    expect(
      await status(
        uploadToR2(r2, { key: "k", body: file(PDF, 100).body, headers: headers(100, "doc.png", "application/pdf") }),
      ),
    ).toBe(415);
    expect(r2.put).not.toHaveBeenCalled();
  });

  it("accepts Office files by ZIP signature and rejects them with a ZIP MIME type", async () => {
    const { r2 } = fakeR2();
    await uploadToR2(r2, { key: "d", body: file(ZIP, 200).body, headers: headers(200, "essay.DOCX", DOCX) });
    expect(r2.put).toHaveBeenCalledTimes(1);
    expect(
      await status(
        uploadToR2(r2, { key: "k", body: file(ZIP, 200).body, headers: headers(200, "essay.docx", "application/zip") }),
      ),
    ).toBe(415);
  });

  it("finds the signature when the first chunks are tiny", async () => {
    const { r2, stored } = fakeR2();
    const f = file(PNG, 300, 1);
    await uploadToR2(r2, { key: "p", body: f.body, headers: headers(300, "a.png", "image/png") });
    expect(stored.get("p")?.bytes).toEqual(f.bytes);
  });

  it("requires a numeric Content-Length (411)", async () => {
    const { r2 } = fakeR2();
    for (const contentLength of [undefined, null, "", "abc", "-5", "1e3"]) {
      expect(
        await status(
          uploadToR2(r2, {
            key: "k",
            body: file(PDF, 10).body,
            headers: { contentLength, contentType: "application/pdf", fileName: "a.pdf" },
          }),
        ),
      ).toBe(411);
    }
  });

  it("requires a file name (400)", async () => {
    const { r2 } = fakeR2();
    expect(
      await status(
        uploadToR2(r2, { key: "k", body: file(PDF, 10).body, headers: { contentLength: "10", contentType: "application/pdf" } }),
      ),
    ).toBe(400);
  });

  it("strips path parts from the stored file name", async () => {
    const { r2 } = fakeR2();
    const result = await uploadToR2(r2, {
      key: "k",
      body: file(PDF, 50).body,
      headers: headers(50, "../../etc/passwd.pdf", "application/pdf"),
    });
    expect(result.fileName).toBe("....etcpasswd.pdf");
    expect(result.key).toBe("k");
  });

  it("returns 400 when the body is shorter than Content-Length", async () => {
    const { r2, stored } = fakeR2();
    expect(
      await status(
        uploadToR2(r2, { key: "k", body: file(PDF, 50).body, headers: headers(100, "a.pdf", "application/pdf") }),
      ),
    ).toBe(400);
    expect(stored.has("k")).toBe(false);
  });

  it("returns 500 when R2 itself fails", async () => {
    const { r2 } = fakeR2();
    r2.put.mockRejectedValueOnce(new Error("R2 unavailable"));
    expect(
      await status(
        uploadToR2(r2, { key: "k", body: file(PDF, 50).body, headers: headers(50, "a.pdf", "application/pdf") }),
      ),
    ).toBe(500);
  });
});

describe("with Workers' FixedLengthStream", () => {
  class StubFixedLengthStream extends TransformStream<Uint8Array, Uint8Array> {
    constructor(length: number) {
      let seen = 0;
      super({
        transform(chunk, c) {
          seen += chunk.byteLength;
          if (seen > length) throw new TypeError("Too many bytes written.");
          c.enqueue(chunk);
        },
        flush() {
          if (seen !== length) throw new TypeError("Too few bytes written.");
        },
      });
    }
  }

  it.each([[0], [0xff], [0xe2, 0x82]])("rejects invalid text before R2 receives the full length (%s)", async (...suffix) => {
    vi.stubGlobal("FixedLengthStream", StubFixedLengthStream);
    try {
      const bytes = [...new TextEncoder().encode("Valid prefix"), ...suffix];
      const { body } = file(bytes, bytes.length, 1);
      let received = 0;
      const r2: R2Like = {
        async put(_, value) {
          if (value instanceof ArrayBuffer) throw new Error("Expected a stream");
          const reader = value.getReader();
          try {
            while (received < bytes.length) {
              const chunk = await reader.read();
              if (chunk.done) break;
              received += chunk.value.byteLength;
            }
          } catch {
            // The native binding can replace the stream's original error.
            throw new TypeError("Stream aborted");
          }
        },
        delete: vi.fn(),
      };
      await expect(uploadToR2(r2, { key: "txt", body, headers: headers(bytes.length, "a.txt", "text/plain") }))
        .rejects.toMatchObject({ status: 415 });
      expect(received).toBeLessThan(bytes.length);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("passes a stream (not a buffer) to R2 and enforces the declared length", async () => {
    vi.stubGlobal("FixedLengthStream", StubFixedLengthStream);
    try {
      const { r2, stored } = fakeR2();
      const f = file(PDF, 3_000, 512);
      await uploadToR2(r2, { key: "s", body: f.body, headers: headers(3_000, "a.pdf", "application/pdf") });
      expect(r2.put.mock.calls[0]![1]).toBeInstanceOf(ReadableStream);
      expect(stored.get("s")?.bytes).toEqual(f.bytes);

      expect(
        await status(
          uploadToR2(r2, { key: "t", body: file(PDF, 50).body, headers: headers(100, "a.pdf", "application/pdf") }),
        ),
      ).toBe(400);
      expect(stored.has("t")).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("deleteOnFailure", () => {
  it("deletes the object through waitUntil and never throws", async () => {
    const { r2, stored } = fakeR2();
    await uploadToR2(r2, { key: "k", body: file(PDF, 20).body, headers: headers(20, "a.pdf", "application/pdf") });
    const pending: Promise<unknown>[] = [];
    deleteOnFailure((p) => pending.push(p), r2, "k");
    await Promise.all(pending);
    expect(r2.delete).toHaveBeenCalledWith("k");
    expect(stored.has("k")).toBe(false);

    r2.delete.mockRejectedValueOnce(new Error("boom"));
    deleteOnFailure((p) => pending.push(p), r2, "k");
    await expect(Promise.all(pending)).resolves.toBeDefined();
  });
});

describe("upload cleanup", () => {
  it("preserves the object when the commit result is unknown", () => {
    expect(uploadWriteRejected(new TypeError("Failed to fetch"))).toBe(false);
    expect(uploadWriteRejected({ cause: { code: "08006" } })).toBe(false);
    expect(uploadWriteRejected(new Error("Could not decode return value"))).toBe(false);
  });

  it("permits cleanup after a rejected submission or a constraint failure", () => {
    expect(uploadWriteRejected(conflict("ALREADY_SUBMITTED", "Duplicate"))).toBe(true);
    expect(uploadWriteRejected({ cause: { code: "23503" } })).toBe(true);
  });
});
