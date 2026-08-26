import { Queue, type ConnectionOptions } from 'bullmq';
import { Redis } from 'ioredis';

function getRedisConnection(): ConnectionOptions {
  const url = process.env.REDIS_URL ?? 'redis://localhost:6379';
  const parsed = new URL(url);
  return {
    host: parsed.hostname,
    port: Number(parsed.port || 6379),
    maxRetriesPerRequest: null,
  };
}

let redis: Redis | null = null;
let waitMarkerQueue: Queue | null = null;

function getRedis(): Redis {
  if (!redis) {
    redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
      maxRetriesPerRequest: null,
    });
  }
  return redis;
}

function getWaitQueue(): Queue {
  if (!waitMarkerQueue) {
    waitMarkerQueue = new Queue('workflow-waits', { connection: getRedisConnection() });
  }
  return waitMarkerQueue;
}

export async function waitWithRedisSupport(waitMs: number, meta?: {
  workflowId?: string;
  executionHint?: string;
}): Promise<void> {
  if (waitMs <= 0) return;

  const key = `wait:${meta?.executionHint ?? 'anon'}:${Date.now()}`;
  const ttlSeconds = Math.max(1, Math.ceil(waitMs / 1000) + 5);

  try {
    await getRedis().set(key, JSON.stringify({
      workflowId: meta?.workflowId ?? null,
      waitMs,
      startedAt: new Date().toISOString(),
    }), 'EX', ttlSeconds);

    if (waitMs >= 5_000) {
      await getWaitQueue().add(
        'wait-marker',
        { key, waitMs, workflowId: meta?.workflowId ?? null },
        { delay: waitMs, removeOnComplete: 20, removeOnFail: 20 },
      );
    }
  } catch (error) {
    console.error(
      JSON.stringify({
        level: 'warn',
        msg: 'wait.redis_unavailable',
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }

  await new Promise((resolve) => setTimeout(resolve, waitMs));
}
