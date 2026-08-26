import type { FastifyReply, FastifyRequest } from 'fastify';
import type { IAuthUser } from '@n8n-rebuild/shared';
import { authConfig } from './config.js';
import { extractBearerToken, verifyAccessToken } from './jwt.js';
import { getDevUser, upsertUserFromToken } from './users.js';

declare module 'fastify' {
  interface FastifyRequest {
    user: IAuthUser;
  }
}

const PUBLIC_PATHS = new Set(['/health', '/auth/config']);

function isPublicRoute(request: FastifyRequest): boolean {
  const path = request.url.split('?')[0];
  if (path.startsWith('/webhook/')) return true;
  if (request.method === 'GET' && PUBLIC_PATHS.has(path)) return true;
  return false;
}

export async function authMiddleware(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  if (isPublicRoute(request)) {
    request.user = getDevUser();
    return;
  }

  if (!authConfig.enabled) {
    request.user = getDevUser();
    return;
  }

  const token = extractBearerToken(request.headers.authorization);
  if (!token) {
    return reply.status(401).send({ error: 'Authentication required' });
  }

  try {
    const payload = await verifyAccessToken(token);
    request.user = await upsertUserFromToken(payload);
  } catch {
    return reply.status(401).send({ error: 'Invalid or expired token' });
  }
}
