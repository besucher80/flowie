import cors from '@fastify/cors';
import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import { authMiddleware } from './auth/middleware.js';
import {
  createFastifyLoggerOptions,
  registerRequestId,
} from './observability/request-id.js';
import {
  isOtelEnabled,
  startOpenTelemetry,
  shutdownOpenTelemetry,
} from './observability/otel.js';
import { getBinaryStorageStatus } from './binary/config.js';
import { cronScheduler } from './services/cron-scheduler.js';
import { closeExecutionQueue, startExecutionWorker } from './services/execution-queue.js';
import { webhookRegistry } from './services/webhook-registry.js';
import { registerRoutes } from './routes/index.js';
import { registerProjectRoutes } from './routes/projects.js';

await startOpenTelemetry();

const port = Number(process.env.API_PORT ?? 3000);
const host = process.env.API_HOST ?? '0.0.0.0';

const app = Fastify({
  logger: createFastifyLoggerOptions(),
  genReqId: (request) => {
    const header = request.headers['x-request-id'];
    return typeof header === 'string' && header.trim() ? header.trim() : randomUUID();
  },
});

registerRequestId(app);

await app.register(cors, {
  origin: ['http://localhost:5173'],
});

app.addHook('onRequest', authMiddleware);

await registerRoutes(app);
await registerProjectRoutes(app);

await webhookRegistry.refresh();
await cronScheduler.refresh();
startExecutionWorker();

async function shutdown() {
  try {
    await closeExecutionQueue();
    await app.close();
    await shutdownOpenTelemetry();
  } finally {
    process.exit(0);
  }
}

process.on('SIGINT', () => {
  void shutdown();
});
process.on('SIGTERM', () => {
  void shutdown();
});

try {
  await app.listen({ port, host });
  const binaryStorage = getBinaryStorageStatus();
  console.log(`API running at http://localhost:${port}`);
  console.log(
    `Binary storage: ${binaryStorage.mode}${binaryStorage.s3Configured ? ` (bucket: ${binaryStorage.bucket}, threshold: ${binaryStorage.thresholdBytes} bytes)` : ''}`,
  );
  if (isOtelEnabled()) {
    console.log('OpenTelemetry tracing: enabled');
  }
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
