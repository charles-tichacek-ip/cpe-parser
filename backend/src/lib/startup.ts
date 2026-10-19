import { HeadBucketCommand } from '@aws-sdk/client-s3';
import { db } from './db.js';
import { s3, bucket } from './storage.js';
import { resolveModel } from './model.js';


const REQUIRED = [
  'DATABASE_URL',
  'ANTHROPIC_API_KEY',
  'CLAUDE_MODEL',
  'FRONTEND_URL',
  'AUTH_URL',
  'ALLOWED_USER_IDS',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'BUCKET_NAME',
  'BUCKET_ENDPOINT_URL',
];

async function check(name: string, fn: () => Promise<void>, errors: string[]) {
  try {
    await fn();
    console.log(`startup check ok: ${name}`);
  } catch (e: any) {
    errors.push(`${name}: ${e.message ?? e}`);
  }
}

export async function runStartupChecks() {
  const errors: string[] = [];

  const missing = REQUIRED.filter(k => !process.env[k]);
  if (process.env.NODE_ENV === 'production' && !process.env.BASE_URL) missing.push('BASE_URL');
  if (missing.length) {
    throw new Error(`Missing environment variables: ${missing.join(', ')}`);
  }

  await Promise.all([
    check('database', async () => { await db.query('SELECT 1'); }, errors),
    check('bucket', async () => { await s3.send(new HeadBucketCommand({ Bucket: bucket })); }, errors),
    check('claude model', resolveModel, errors),
  ]);

  if (errors.length) throw new Error(`Startup checks failed:\n  ${errors.join('\n  ')}`);
}
