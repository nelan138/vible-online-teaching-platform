import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import type { R2Bucket } from "../utils/upload-event";

export const bucketName = "vible-files";

export function createStorageClient() {
  const { AWS_ENDPOINT_URL_S3, AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY } = process.env;
  if (!AWS_ENDPOINT_URL_S3 || !AWS_REGION || !AWS_ACCESS_KEY_ID || !AWS_SECRET_ACCESS_KEY) {
    throw new Error("Neon Object Storage is not configured.");
  }
  return new S3Client({
    endpoint: AWS_ENDPOINT_URL_S3,
    region: AWS_REGION,
    credentials: { accessKeyId: AWS_ACCESS_KEY_ID, secretAccessKey: AWS_SECRET_ACCESS_KEY },
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
}

export function isMissingObject(error: unknown) {
  return error instanceof S3ServiceException && error.$metadata.httpStatusCode === 404
    && error.name !== "NoSuchBucket";
}

export function neonBucket(client: S3Client): R2Bucket {
  return {
    async put(key, value, options) {
      // The Node upload path has already validated and bounded the buffer to 20 MiB.
      if (!(value instanceof ArrayBuffer)) throw new TypeError("Expected a buffered upload.");
      await client.send(new PutObjectCommand({
        Bucket: bucketName,
        Key: key,
        Body: new Uint8Array(value),
        ContentType: options?.httpMetadata?.contentType,
      }));
    },
    async get(key) {
      try {
        const result = await client.send(new GetObjectCommand({ Bucket: bucketName, Key: key }));
        if (!result.Body) throw new Error("Missing storage response body.");
        return { body: result.Body.transformToWebStream() };
      } catch (error) {
        if (isMissingObject(error)) return null;
        throw error;
      }
    },
    async delete(key) {
      await client.send(new DeleteObjectCommand({ Bucket: bucketName, Key: key }));
    },
  };
}
