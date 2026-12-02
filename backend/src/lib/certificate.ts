import type { FastifyReply } from 'fastify';
import { getObjectStream } from './storage.js';

// Send a stored certificate PDF inline, proxied through this API.
export async function sendCertificate(reply: FastifyReply, key: string) {
  let object;
  try {
    object = await getObjectStream(key);
  } catch (e: any) {
    if (e?.name === 'NoSuchKey' || e?.$metadata?.httpStatusCode === 404) {
      return reply.code(404).send({ error: 'Certificate file not found in storage' });
    }
    throw e;
  }

  const filename = (key.split('/').pop() ?? 'certificate.pdf').replace(/[^\w.-]/g, '_');
  reply
    .header('Content-Type', 'application/pdf')
    .header('Content-Disposition', `inline; filename="${filename}"`)
    .header('Cache-Control', 'private, max-age=300');
  if (object.length !== undefined) reply.header('Content-Length', object.length);
  return reply.send(object.body);
}
