import "server-only";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/** How long a playback URL works. The player asks for a fresh one when it expires. */
export const STREAM_URL_SECONDS = 10 * 60;
/** How long an instructor has to start an upload after asking for one. */
export const UPLOAD_URL_SECONDS = 15 * 60;

function config() {
  const endpoint = process.env.S3_ENDPOINT;
  const bucket = process.env.S3_BUCKET;
  const accessKeyId = process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
  if (!bucket || !accessKeyId || !secretAccessKey) {
    throw new Error("Object storage is not configured. Set S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY (see .env.example).");
  }
  return {
    endpoint: endpoint || undefined,
    publicEndpoint: process.env.S3_PUBLIC_ENDPOINT || endpoint || undefined,
    region: process.env.S3_REGION || "us-east-1",
    bucket,
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== "false",
  };
}

type Clients = { server: S3Client; signer: S3Client; bucket: string };
const globalForS3 = globalThis as unknown as { skillhubS3?: Clients };

function clients(): Clients {
  if (globalForS3.skillhubS3) return globalForS3.skillhubS3;
  const c = config();
  const make = (endpoint: string | undefined) =>
    new S3Client({
      endpoint,
      region: c.region,
      credentials: c.credentials,
      forcePathStyle: c.forcePathStyle,
      // Only send checksums when the operation needs them; presigned browser
      // uploads can't compute the SDK's default CRC32 header.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
  const server = make(c.endpoint);
  // URLs handed to browsers are signed for the public endpoint.
  const signer = c.publicEndpoint === c.endpoint ? server : make(c.publicEndpoint);
  globalForS3.skillhubS3 = { server, signer, bucket: c.bucket };
  return globalForS3.skillhubS3;
}

/** A presigned PUT for exactly this key, content type and size. */
export async function presignUpload(key: string, contentType: string, sizeBytes: number): Promise<string> {
  const { signer, bucket } = clients();
  return getSignedUrl(signer, new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType, ContentLength: sizeBytes }), {
    expiresIn: UPLOAD_URL_SECONDS,
    signableHeaders: new Set(["content-type", "content-length"]),
  });
}

/** A short-lived presigned GET; the browser streams it with Range requests. */
export async function presignStream(key: string, contentType: string): Promise<string> {
  const { signer, bucket } = clients();
  return getSignedUrl(signer, new GetObjectCommand({ Bucket: bucket, Key: key, ResponseContentType: contentType }), {
    expiresIn: STREAM_URL_SECONDS,
  });
}

/** Size and type of a stored object, or null if it doesn't exist. */
export async function statObject(key: string): Promise<{ size: number; contentType: string | null } | null> {
  const { server, bucket } = clients();
  try {
    const head = await server.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return { size: Number(head.ContentLength ?? 0), contentType: head.ContentType ?? null };
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (status === 404 || (error as { name?: string }).name === "NotFound") return null;
    throw error;
  }
}

export async function deleteObject(key: string): Promise<void> {
  const { server, bucket } = clients();
  await server.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

/** Server-side upload (seed script and tests). The app itself never proxies video bytes. */
export async function putObject(key: string, body: Uint8Array, contentType: string): Promise<void> {
  const { server, bucket } = clients();
  await server.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }));
}
