import { Queue, QueueEvents, Worker, type ConnectionOptions } from 'bullmq';
import type { IWorkflow, IWorkflowExecuteOptions, IWorkflowExecution } from '@n8n-rebuild/shared';
import { runAndPersistWorkflow } from './workflow-runner.js';

export interface ExecutionJobData {
  workflow: IWorkflow;
  options?: IWorkflowExecuteOptions;
}

const QUEUE_NAME = 'workflow-executions';

function getRedisConnection(): ConnectionOptions {
  const url = process.env.REDIS_URL ?? 'redis://localhost:6379';
  const parsed = new URL(url);

  return {
    host: parsed.hostname,
    port: Number(parsed.port || 6379),
    maxRetriesPerRequest: null,
  };
}

let queue: Queue<ExecutionJobData, IWorkflowExecution> | null = null;
let queueEvents: QueueEvents | null = null;
let worker: Worker<ExecutionJobData, IWorkflowExecution> | null = null;

function getQueue() {
  if (!queue) {
    queue = new Queue<ExecutionJobData, IWorkflowExecution>(QUEUE_NAME, {
      connection: getRedisConnection(),
    });
  }
  return queue;
}

function getQueueEvents() {
  if (!queueEvents) {
    queueEvents = new QueueEvents(QUEUE_NAME, {
      connection: getRedisConnection(),
    });
  }
  return queueEvents;
}

export function startExecutionWorker(): void {
  if (worker) return;

  worker = new Worker<ExecutionJobData, IWorkflowExecution>(
    QUEUE_NAME,
    async (job) => runAndPersistWorkflow(job.data.workflow, job.data.options),
    {
      connection: getRedisConnection(),
      concurrency: Number(process.env.EXECUTION_CONCURRENCY ?? 2),
    },
  );

  worker.on('failed', (job, error) => {
    console.error(`Execution job ${job?.id} failed:`, error);
  });

  console.log('Execution worker started (BullMQ)');
}

export async function enqueueWorkflowExecution(
  workflow: IWorkflow,
  options?: IWorkflowExecuteOptions,
): Promise<IWorkflowExecution> {
  const job = await getQueue().add(
    'execute',
    { workflow, options },
    {
      removeOnComplete: 100,
      removeOnFail: 100,
    },
  );

  const result = await job.waitUntilFinished(getQueueEvents(), 60_000);
  return result;
}

export async function closeExecutionQueue(): Promise<void> {
  await worker?.close();
  await queueEvents?.close();
  await queue?.close();
  worker = null;
  queueEvents = null;
  queue = null;
}
