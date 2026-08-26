import cron from 'node-cron';
import type { INodeExecutionData, IWorkflow } from '@n8n-rebuild/shared';
import { db } from '../db/index.js';
import { workflows } from '../db/schema.js';
import { enqueueWorkflowExecution } from './execution-queue.js';
import { mapWorkflowRow } from './workflow-runner.js';
import { recordExecutionStart } from '../audit/service.js';

export class CronScheduler {
  private jobs = new Map<string, cron.ScheduledTask>();

  async refresh(): Promise<void> {
    this.stopAll();

    const rows = await db.select().from(workflows);
    let count = 0;

    for (const row of rows) {
      const workflow = mapWorkflowRow(row);

      for (const node of workflow.nodes) {
        if (node.type !== 'cronTrigger') continue;

        const expression = String(node.data.parameters.cronExpression ?? '').trim();
        if (!expression || !cron.validate(expression)) {
          console.warn(`Invalid cron expression on workflow ${workflow.id}: ${expression}`);
          continue;
        }

        const jobId = `${workflow.id}:${node.id}`;
        const timezone = String(node.data.parameters.timezone ?? 'Europe/Berlin');

        const task = cron.schedule(
          expression,
          async () => {
            const triggerItems: INodeExecutionData[] = [
              {
                json: {
                  timestamp: new Date().toISOString(),
                  cronExpression: expression,
                  timezone,
                  trigger: 'cron',
                },
              },
            ];

            try {
              console.log(`Cron firing: ${workflow.name} (${expression})`);
              const execution = await enqueueWorkflowExecution(workflow, {
                triggerNodeId: node.id,
                triggerItems,
              });
              await recordExecutionStart({
                workflow,
                executionId: execution.id,
                source: 'cron',
              });
            } catch (error) {
              console.error(`Cron execution failed for ${workflow.name}:`, error);
            }
          },
          { timezone },
        );

        this.jobs.set(jobId, task);
        count++;
      }
    }

    console.log(`Cron jobs scheduled: ${count}`);
  }

  stopAll(): void {
    for (const task of this.jobs.values()) {
      task.stop();
    }
    this.jobs.clear();
  }
}

export const cronScheduler = new CronScheduler();
