import {
  DeleteObjectsCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  type S3Client,
} from "@aws-sdk/client-s3";
import { bucketName, createStorageClient, isMissingObject, neonBucket } from "../../server/storage/neon";
import { checkpointKey, runJob } from "./index";
import type { BucketPort, ScanPosition } from "./reconcile";

export function neonPort(client: S3Client): BucketPort {
  return {
    async list(cursor, limit) {
      const page = await client.send(new ListObjectsV2Command({
        Bucket: bucketName, ContinuationToken: cursor, MaxKeys: limit,
      }));
      return {
        objects: (page.Contents ?? []).map(item => {
          if (!item.Key || !item.LastModified) throw new Error("Incomplete object metadata.");
          return { key: item.Key, uploaded: item.LastModified };
        }),
        cursor: page.NextContinuationToken,
      };
    },
    async delete(keys) {
      const result = await client.send(new DeleteObjectsCommand({
        Bucket: bucketName, Delete: { Objects: keys.map(Key => ({ Key })) },
      }));
      if (result.Errors?.length) throw new Error("Some files could not be deleted.");
    },
    async exists(key) {
      try {
        await client.send(new HeadObjectCommand({ Bucket: bucketName, Key: key }));
        return true;
      } catch (error) {
        if (isMissingObject(error)) return false;
        throw error;
      }
    },
  };
}

export default {
  async fetch(request: Request) {
    // Neon strips client-supplied X-Neon-* headers at its gateway.
    if (request.method !== "POST" || !request.headers.get("X-Neon-Trigger-Invocation-Id")) {
      return new Response(null, { status: 403 });
    }
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) throw new Error("Missing database configuration.");
    const client = createStorageClient();
    const bucket = neonBucket(client);
    const checkpoint = await bucket.get(checkpointKey);
    const resume: ScanPosition | undefined = checkpoint
      ? await new Response(checkpoint.body).json()
      : undefined;
    await runJob(neonPort(client), databaseUrl, resume, next =>
      bucket.put(checkpointKey, new TextEncoder().encode(JSON.stringify(next)).buffer),
    );
    return new Response(null, { status: 204 });
  },
};
