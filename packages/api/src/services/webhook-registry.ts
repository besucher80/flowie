import type { IWorkflow, IWorkflowNode } from '@n8n-rebuild/shared';
import { db } from '../db/index.js';
import { workflows } from '../db/schema.js';
import { mapWorkflowRow } from './workflow-runner.js';

export interface WebhookRoute {
  path: string;
  workflowId: string;
  nodeId: string;
  httpMethod: string;
}

function normalizePath(raw: string): string {
  return raw.trim().replace(/^\/+|\/+$/g, '').toLowerCase();
}

function isValidPath(path: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path);
}

export class WebhookRegistry {
  private routes = new Map<string, WebhookRoute>();

  async refresh(): Promise<void> {
    this.routes.clear();
    const rows = await db.select().from(workflows);

    for (const row of rows) {
      const workflow = mapWorkflowRow(row);
      for (const node of workflow.nodes) {
        if (node.type !== 'webhookTrigger') continue;

        const path = normalizePath(String(node.data.parameters.path ?? ''));
        if (!path || !isValidPath(path)) continue;

        if (this.routes.has(path)) {
          console.warn(`Webhook path "${path}" already registered, skipping duplicate`);
          continue;
        }

        const httpMethod = String(node.data.parameters.httpMethod ?? 'POST').toUpperCase();

        this.routes.set(path, {
          path,
          workflowId: workflow.id,
          nodeId: node.id,
          httpMethod,
        });
      }
    }

    console.log(`Webhooks registered: ${this.routes.size}`);
  }

  resolve(path: string): WebhookRoute | undefined {
    return this.routes.get(normalizePath(path));
  }

  list(): WebhookRoute[] {
    return Array.from(this.routes.values());
  }
}

export const webhookRegistry = new WebhookRegistry();

export function findWebhookNode(workflow: IWorkflow, nodeId: string): IWorkflowNode | undefined {
  return workflow.nodes.find((n) => n.id === nodeId && n.type === 'webhookTrigger');
}
