import type { IWorkflowExecution } from '@n8n-rebuild/shared';

const webhookUrl = process.env.EXECUTION_LOG_WEBHOOK_URL?.trim() || null;

export async function emitExecutionLog(execution: IWorkflowExecution, meta?: {
  workflowName?: string;
  requestId?: string | null;
  source?: string;
}): Promise<void> {
  const payload = {
    type: 'execution.finished',
    timestamp: new Date().toISOString(),
    requestId: meta?.requestId ?? null,
    source: meta?.source ?? 'unknown',
    workflowId: execution.workflowId,
    workflowName: meta?.workflowName,
    executionId: execution.id,
    status: execution.status,
    error: execution.error ?? null,
    startedAt: execution.startedAt,
    finishedAt: execution.finishedAt ?? null,
    nodeCount: execution.results.length,
    failedNodes: execution.results
      .filter((result) => result.status === 'error')
      .map((result) => ({ nodeId: result.nodeId, nodeType: result.nodeType, error: result.error })),
  };

  console.log(JSON.stringify({ level: 'info', msg: 'execution.finished', ...payload }));

  if (!webhookUrl) return;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timeout);
  } catch (error) {
    console.error(
      JSON.stringify({
        level: 'error',
        msg: 'execution.log_webhook_failed',
        error: error instanceof Error ? error.message : String(error),
        webhookUrl,
      }),
    );
  }
}
