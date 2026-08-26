import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyServerOptions } from 'fastify';

declare module 'fastify' {
  interface FastifyRequest {
    requestId: string;
  }
}

export function createFastifyLoggerOptions(): FastifyServerOptions['logger'] {
  return {
    level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
    redact: ['req.headers.authorization', 'req.headers.cookie'],
    serializers: {
      req(request) {
        return {
          method: request.method,
          url: request.url,
          requestId: (request as { requestId?: string }).requestId,
        };
      },
    },
  };
}

export function registerRequestId(app: FastifyInstance): void {
  app.addHook('onRequest', async (request, reply) => {
    const header = request.headers['x-request-id'];
    const requestId =
      typeof header === 'string' && header.trim().length > 0 ? header.trim() : randomUUID();
    request.requestId = requestId;
    reply.header('x-request-id', requestId);
    request.log = request.log.child({ requestId });
  });
}
