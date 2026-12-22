import { NoSuchKey, type S3Client } from "@aws-sdk/client-s3";
import { expect, it, vi } from "vitest";
import { neonBucket } from "../server/storage/neon";
import handler, { neonPort } from "../workers/reconciler/neon";

it("rejects unscheduled calls before reaching storage or Postgres", async () => {
  const res = await handler.fetch(new Request("https://example.test/", { method: "POST" }));
  expect(res.status).toBe(403);
});

it("distinguishes missing objects from storage failures", async () => {
  const missing = new NoSuchKey({ message: "missing", $metadata: { httpStatusCode: 404 } });
  const send = vi.fn().mockRejectedValueOnce(missing).mockRejectedValueOnce(missing)
    .mockRejectedValue(new Error("offline"));
  const client = { send } as unknown as S3Client;
  expect(await neonBucket(client).get("file")).toBeNull();
  expect(await neonPort(client).exists("file")).toBe(false);
  await expect(neonBucket(client).get("file")).rejects.toThrow("offline");
  await expect(neonPort(client).exists("file")).rejects.toThrow("offline");
});

it("preserves opaque pagination tokens and catches partial batch failures", async () => {
  const uploaded = new Date();
  const send = vi.fn().mockResolvedValueOnce({
    Contents: [{ Key: "file", LastModified: uploaded }], NextContinuationToken: "next",
  }).mockResolvedValueOnce({ Errors: [{ Key: "file" }] });
  const port = neonPort({ send } as unknown as S3Client);
  expect(await port.list("cursor", 10)).toEqual({
    objects: [{ key: "file", uploaded }], cursor: "next",
  });
  expect(send.mock.calls[0]![0].input).toMatchObject({ ContinuationToken: "cursor", MaxKeys: 10 });
  await expect(port.delete(["file"])).rejects.toThrow("could not be deleted");
});
