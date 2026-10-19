import Fastify from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import { authPlugin } from '@ipcharles/auth-client/fastify';
import { uploadRoutes } from './routes/upload.js';
import { stagingRoutes } from './routes/staging.js';
import { recordsRoutes } from './routes/records.js';
import { downloadRoutes } from './routes/download.js';
import { runStartupChecks } from './lib/startup.js';

try {
  await runStartupChecks();
} catch (e: any) {
  console.error(e.message);
  process.exit(1);
}

const port = Number(process.env.PORT ?? 3001);
const frontendOrigin = process.env.FRONTEND_URL!;
const allowedUserIds = new Set(
  (process.env.ALLOWED_USER_IDS ?? '').split(',').map(s => s.trim()).filter(Boolean)
);

const app = Fastify({ logger: true });

await app.register(cors, {
  origin: [frontendOrigin],
  credentials: true,
  methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
});

await app.register(multipart, {
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB — generous for a ZIP
});

// Identity comes only from the shared auth.ipcharles.com cookie; request.user is set after it is verified.
await app.register(authPlugin, {
  authUrl: process.env.AUTH_URL!,
  allow: user => allowedUserIds.has(user.id),
  baseUrl: process.env.BASE_URL ?? `http://localhost:${port}`,
  origins: [frontendOrigin],
  publicPaths: ['/health'],
});

await app.register(uploadRoutes, { prefix: '/api' });
await app.register(stagingRoutes, { prefix: '/api' });
await app.register(recordsRoutes, { prefix: '/api' });
await app.register(downloadRoutes, { prefix: '/api' });

app.get('/health', async () => ({ ok: true }));

await app.listen({ port, host: '0.0.0.0' });
console.log(`CPE Parser backend running on port ${port}`);
