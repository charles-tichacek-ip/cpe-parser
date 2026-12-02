import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Readable } from 'stream';

export const s3 = new S3Client({
  endpoint: process.env.BUCKET_ENDPOINT_URL,
  region: process.env.AWS_REGION ?? 'auto',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
  forcePathStyle: true,
});

export const bucket = process.env.BUCKET_NAME!;

export async function uploadFile(buffer: Buffer, key: string): Promise<string> {
  await s3.send(new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: buffer,
    ContentType: 'application/pdf',
  }));
  return key;
}

// Stream an object through the backend so the browser never has to talk to the bucket's domain
// (corporate TLS-inspection proxies often reject the storage endpoint's certificate).
export async function getObjectStream(key: string): Promise<{ body: Readable; length?: number }> {
  const out = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  return { body: out.Body as Readable, length: out.ContentLength };
}

export async function getSignedDownloadUrl(key: string, expiresIn = 3600): Promise<string> {
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn });
}
