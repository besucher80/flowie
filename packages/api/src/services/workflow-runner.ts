import { eq } from 'drizzle-orm';
import { executeWorkflow, findTriggerNodes } from '@n8n-rebuild/engine';
import type {
  INodeExecutionData,
  IWorkflow,
  IWorkflowExecuteOptions,
  IWorkflowExecution,
  OutboundHttpCall,
} from '@n8n-rebuild/shared';
import { offloadExecutionBinaries } from '../binary/storage.js';
import { resolveCredentialData } from '../credentials/service.js';
import { db } from '../db/index.js';
import { executions, workflows } from '../db/schema.js';
import { emitExecutionLog } from '../observability/execution-log.js';
import { withSpan } from '../observability/otel.js';
import { canAccessWorkflow } from '../projects/access.js';
import { sendWebhookResponse } from './webhook-response-channel.js';
import { getDevUser } from '../auth/users.js';
import { authConfig } from '../auth/config.js';
import { waitWithRedisSupport } from './wait-support.js';

function mapWorkflowRow(row: typeof workflows.$inferSelect): IWorkflow {
  return {
    id: row.id,
    name: row.name,
    nodes: row.nodes,
    connections: row.connections,
    settings: row.settings ?? {},
    ownerId: row.ownerId ?? null,
    projectId: row.projectId ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function loadWorkflowById(id: string): Promise<IWorkflow | null> {
  const [row] = await db.select().from(workflows).where(eq(workflows.id, id));
  return row ? mapWorkflowRow(row) : null;
}

async function persistExecution(execution: IWorkflowExecution): Promise<IWorkflowExecution> {
  const stored = await offloadExecutionBinaries(execution);

  await db.insert(executions).values({
    id: stored.id,
    workflowId: stored.workflowId,
    status: stored.status,
    results: stored.results,
    outbound: stored.outbound ?? [],
    error: stored.error,
    startedAt: new Date(stored.startedAt),
    finishedAt: stored.finishedAt ? new Date(stored.finishedAt) : null,
  });

  return stored;
}

async function executeSubWorkflow(
  parentWorkflow: IWorkflow,
  workflowId: string,
  items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
  if (workflowId === parentWorkflow.id) {
    throw new Error('A workflow cannot execute itself');
  }

  const child = await loadWorkflowById(workflowId);
  if (!child) {
    throw new Error(`Sub-workflow not found: ${workflowId}`);
  }

  const actor = authConfig.enabled
    ? {
        id: parentWorkflow.ownerId ?? getDevUser().id,
        keycloakSub: 'workflow-runner',
        email: 'runner@local',
        displayName: 'Workflow Runner',
        role: 'editor' as const,
      }
    : getDevUser();

  if (!(await canAccessWorkflow(actor, {
    ownerId: child.ownerId ?? null,
    projectId: child.projectId ?? null,
  }, 'execute'))) {
    throw new Error(`Sub-workflow ${workflowId} is not accessible`);
  }

  const trigger =
    findTriggerNodes(child).find((node) => node.type === 'manualTrigger') ??
    findTriggerNodes(child)[0];

  if (!trigger) {
    throw new Error(`Sub-workflow ${workflowId} has no trigger node`);
  }

  const execution = await executeWorkflow(child, {
    triggerNodeId: trigger.id,
    triggerItems: items.length > 0 ? items : [{ json: {} }],
    getCredentials: (credentialId) =>
      resolveCredentialData(credentialId, child.ownerId ?? parentWorkflow.ownerId ?? null),
    executeSubWorkflow: (nestedId, nestedItems) =>
      executeSubWorkflow(child, nestedId, nestedItems),
    wait: (ms) => waitWithRedisSupport(ms, { workflowId: child.id }),
  });

  if (execution.status === 'error') {
    throw new Error(execution.error ?? `Sub-workflow ${workflowId} failed`);
  }

  const lastSuccess = [...execution.results].reverse().find((result) => result.status === 'success');
  return lastSuccess?.output ?? [];
}

async function runErrorWorkflow(
  parentExecution: IWorkflowExecution,
  parentWorkflow: IWorkflow,
): Promise<string | undefined> {
  const errorWorkflowId = parentWorkflow.settings?.errorWorkflowId;
  if (!errorWorkflowId || parentExecution.status !== 'error') return undefined;

  const errorWorkflow = await loadWorkflowById(errorWorkflowId);
  if (!errorWorkflow) return undefined;

  const errorTrigger = findTriggerNodes(errorWorkflow).find((node) => node.type === 'errorTrigger');
  if (!errorTrigger) return undefined;

  const failedNode = parentExecution.results.find((result) => result.status === 'error');

  const errorExecution = await executeWorkflow(errorWorkflow, {
    triggerNodeId: errorTrigger.id,
    triggerItems: [
      {
        json: {
          parentWorkflowId: parentWorkflow.id,
          parentExecutionId: parentExecution.id,
          error: parentExecution.error,
          failedNodeId: failedNode?.nodeId,
          failedNodeType: failedNode?.nodeType,
          failedNodeError: failedNode?.error,
        },
      },
    ],
    getCredentials: (credentialId) =>
      resolveCredentialData(credentialId, errorWorkflow.ownerId ?? null),
    wait: (ms) => waitWithRedisSupport(ms, { workflowId: errorWorkflow.id }),
  });

  const storedErrorExecution = await persistExecution(errorExecution);
  await emitExecutionLog(storedErrorExecution, {
    workflowName: errorWorkflow.name,
    source: 'error-workflow',
  });
  return storedErrorExecution.id;
}

export async function runAndPersistWorkflow(
  workflow: IWorkflow,
  options?: IWorkflowExecuteOptions,
): Promise<IWorkflowExecution> {
  return withSpan(
    'workflow.execute',
    {
      'workflow.id': workflow.id,
      'workflow.name': workflow.name,
      'workflow.node_count': workflow.nodes.length,
    },
    async (span) => {
      const outboundLog: OutboundHttpCall[] = options?.outboundLog ?? [];
      const executeOptions: IWorkflowExecuteOptions = {
        ...options,
        outboundLog,
        getCredentials: (credentialId) =>
          resolveCredentialData(credentialId, workflow.ownerId ?? null),
        executeSubWorkflow: (workflowId, items) =>
          executeSubWorkflow(workflow, workflowId, items),
        wait: (ms) =>
          waitWithRedisSupport(ms, {
            workflowId: workflow.id,
            executionHint: options?.triggerNodeId ?? workflow.id,
          }),
        sendWebhookResponse: options?.webhookResponseToken
          ? (response) => sendWebhookResponse(options.webhookResponseToken!, response)
          : options?.sendWebhookResponse,
      };

      const execution = await executeWorkflow(workflow, executeOptions);
      if (!execution.outbound && outboundLog.length > 0) {
        execution.outbound = [...outboundLog];
      }
      const storedExecution = await persistExecution(execution);

      span.setAttribute('execution.id', storedExecution.id);
      span.setAttribute('execution.status', storedExecution.status);
      span.setAttribute('execution.node_results', storedExecution.results.length);
      span.setAttribute('execution.dry_run', Boolean(storedExecution.dryRun));
      span.setAttribute('execution.outbound_calls', storedExecution.outbound?.length ?? 0);

      await emitExecutionLog(storedExecution, {
        workflowName: workflow.name,
        source: options?.triggerNodeId ? 'triggered' : 'manual',
      });

      const errorWorkflowExecutionId = await runErrorWorkflow(storedExecution, workflow);
      if (errorWorkflowExecutionId) {
        span.setAttribute('execution.error_workflow_id', errorWorkflowExecutionId);
        return { ...storedExecution, errorWorkflowExecutionId };
      }

      return storedExecution;
    },
  );
}

export { mapWorkflowRow, loadWorkflowById };
