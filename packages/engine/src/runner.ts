import { getNodeType } from '@n8n-rebuild/nodes';
import { createDryRunIntercept, resolveExpressions, runWithHttpRuntime } from '@n8n-rebuild/shared';
import type {
  IExecuteFunctions,
  INodeExecutionData,
  INodeExecutionResult,
  IWorkflow,
  IWorkflowExecuteOptions,
  IWorkflowExecution,
  IWorkflowNode,
  OutboundHttpCall,
} from '@n8n-rebuild/shared';
import {
  createErrorItems,
  ensureOutputSlots,
  executeNodeWithRetry,
  getErrorOutputIndex,
  getNodeSettings,
} from './error-handling.js';
import {
  findTriggerNodes,
  getIncomingConnections,
  getOutgoingConnections,
  validateWorkflow,
} from './graph.js';

function resolveTargetInputIndex(targetHandle?: string | null): number {
  if (!targetHandle || targetHandle === 'main' || targetHandle === '0') return 0;
  const asNumber = Number(targetHandle);
  if (!Number.isNaN(asNumber) && asNumber >= 0) return asNumber;
  return 0;
}

function createExecuteFunctions(
  node: IWorkflowNode,
  inputSlots: INodeExecutionData[][],
  options?: IWorkflowExecuteOptions,
): IExecuteFunctions {
  const flatInput = inputSlots.flat();

  return {
    getInputData: (inputIndex?: number) => {
      if (inputIndex === undefined) return flatInput;
      return inputSlots[inputIndex] ?? [];
    },
    getNodeParameter: (name: string, itemIndex = 0) => {
      let raw = node.data.parameters[name];
      if (raw === undefined) {
        const nodeType = getNodeType(node.type);
        const property = nodeType?.description.properties.find((p) => p.name === name);
        raw = property?.default;
      }
      const itemJson = flatInput[itemIndex]?.json ?? flatInput[0]?.json ?? {};
      const itemBinary = flatInput[itemIndex]?.binary ?? flatInput[0]?.binary;
      return resolveExpressions(raw, { json: itemJson, itemIndex, binary: itemBinary });
    },
    getCredentials: options?.getCredentials,
    executeWorkflow: options?.executeSubWorkflow,
    wait: options?.wait,
    sendWebhookResponse: options?.sendWebhookResponse,
  };
}

function resolveOutputIndex(nodeType: string, sourceHandle?: string | null): number {
  const type = getNodeType(nodeType);
  if (!type) return 0;

  if (!sourceHandle || sourceHandle === 'main') return 0;
  if (sourceHandle === 'error') return getErrorOutputIndex(nodeType, getNodeType);

  const index = type.description.outputs.indexOf(sourceHandle);
  return index >= 0 ? index : 0;
}

function collectNodeInputSlots(
  workflow: IWorkflow,
  nodeId: string,
  triggerId: string,
  nodeOutputs: Map<string, INodeExecutionData[][]>,
  triggerItems?: INodeExecutionData[],
): INodeExecutionData[][] {
  if (nodeId === triggerId) {
    return [triggerItems ?? []];
  }

  const node = workflow.nodes.find((n) => n.id === nodeId);
  const nodeType = node ? getNodeType(node.type) : undefined;
  const slotCount = Math.max(1, nodeType?.description.inputs.length ?? 1);
  const slots: INodeExecutionData[][] = Array.from({ length: slotCount }, () => []);

  const incoming = getIncomingConnections(workflow, nodeId);
  for (const connection of incoming) {
    const sourceNode = workflow.nodes.find((n) => n.id === connection.source);
    if (!sourceNode) continue;

    const sourceOutputs = nodeOutputs.get(connection.source);
    if (!sourceOutputs) continue;

    const outputIndex = resolveOutputIndex(sourceNode.type, connection.sourceHandle);
    const items = sourceOutputs[outputIndex] ?? [];
    const inputIndex = resolveTargetInputIndex(connection.targetHandle);
    const slot = Math.min(inputIndex, slotCount - 1);
    slots[slot] = slots[slot].concat(items);
  }

  return slots;
}

function allParentsReady(
  workflow: IWorkflow,
  nodeId: string,
  triggerId: string,
  nodeOutputs: Map<string, INodeExecutionData[][]>,
): boolean {
  if (nodeId === triggerId) return true;

  const incoming = getIncomingConnections(workflow, nodeId);
  if (incoming.length === 0) return false;

  return incoming.every((connection) => nodeOutputs.has(connection.source));
}

function resolveTriggers(
  workflow: IWorkflow,
  options?: IWorkflowExecuteOptions,
): IWorkflowNode[] {
  if (options?.triggerNodeId) {
    const node = workflow.nodes.find((n) => n.id === options.triggerNodeId);
    if (!node) throw new Error(`Trigger node not found: ${options.triggerNodeId}`);
    return [node];
  }

  const triggers = findTriggerNodes(workflow);
  const manual = triggers.find((n) => n.type === 'manualTrigger');
  if (manual) return [manual];

  return triggers.slice(0, 1);
}

function shouldExecuteNode(
  workflow: IWorkflow,
  nodeId: string,
  triggerId: string,
  inputSlots: INodeExecutionData[][],
): boolean {
  if (nodeId === triggerId) return true;

  const incoming = getIncomingConnections(workflow, nodeId);
  if (incoming.length === 0) return false;

  const node = workflow.nodes.find((n) => n.id === nodeId);
  const nodeType = node ? getNodeType(node.type) : undefined;
  const multiInput = (nodeType?.description.inputs.length ?? 1) > 1;

  // Multi-input nodes (Merge) may run with empty slots once all parents finished
  if (multiInput) return true;

  return inputSlots.flat().length > 0;
}

function flattenOutputs(outputArrays: INodeExecutionData[][]): INodeExecutionData[] {
  return outputArrays.flat();
}

function tryEnqueueTarget(
  workflow: IWorkflow,
  targetId: string,
  triggerId: string,
  queue: string[],
  queued: Set<string>,
  executed: Set<string>,
  nodeOutputs: Map<string, INodeExecutionData[][]>,
) {
  if (executed.has(targetId) || queued.has(targetId)) return;
  if (!allParentsReady(workflow, targetId, triggerId, nodeOutputs)) return;
  queue.push(targetId);
  queued.add(targetId);
}

function enqueueTargets(
  workflow: IWorkflow,
  nodeId: string,
  triggerId: string,
  queue: string[],
  queued: Set<string>,
  executed: Set<string>,
  nodeOutputs: Map<string, INodeExecutionData[][]>,
  sourceHandle?: string | null,
) {
  for (const connection of getOutgoingConnections(workflow, nodeId)) {
    if (sourceHandle !== undefined) {
      const handle = connection.sourceHandle ?? 'main';
      if (handle !== sourceHandle) continue;
    }

    tryEnqueueTarget(
      workflow,
      connection.target,
      triggerId,
      queue,
      queued,
      executed,
      nodeOutputs,
    );
  }
}

async function runWorkflowGraph(
  workflow: IWorkflow,
  options: IWorkflowExecuteOptions | undefined,
  results: INodeExecutionResult[],
  nodeOutputs: Map<string, INodeExecutionData[][]>,
): Promise<void> {
  const triggers = resolveTriggers(workflow, options);

  for (const trigger of triggers) {
    const triggerItems =
      options?.triggerNodeId === trigger.id ? options.triggerItems : undefined;

    const queue: string[] = [trigger.id];
    const queued = new Set<string>([trigger.id]);
    const executed = new Set<string>();

    while (queue.length > 0) {
      const nodeId = queue.shift()!;
      queued.delete(nodeId);

      const node = workflow.nodes.find((n) => n.id === nodeId);
      if (!node) continue;

      const nodeType = getNodeType(node.type);
      if (!nodeType) {
        throw new Error(`Unknown node type: ${node.type}`);
      }

      if (!allParentsReady(workflow, nodeId, trigger.id, nodeOutputs) && nodeId !== trigger.id) {
        continue;
      }

      const inputSlots = collectNodeInputSlots(
        workflow,
        nodeId,
        trigger.id,
        nodeOutputs,
        triggerItems,
      );

      if (!shouldExecuteNode(workflow, nodeId, trigger.id, inputSlots)) {
        // Mark empty branch as executed so downstream multi-input can proceed
        nodeOutputs.set(node.id, [[]]);
        executed.add(node.id);
        enqueueTargets(
          workflow,
          node.id,
          trigger.id,
          queue,
          queued,
          executed,
          nodeOutputs,
        );
        continue;
      }

      const nodeStartedAt = new Date().toISOString();
      const settings = getNodeSettings(node.data.settings);
      const context = createExecuteFunctions(node, inputSlots, options);
      const attempt = await executeNodeWithRetry(nodeType, context, node.data.settings);
      const errorSlot = getErrorOutputIndex(node.type, getNodeType);
      const flatInput = inputSlots.flat();

      if (attempt.success && attempt.outputArrays) {
        const outputArrays = ensureOutputSlots(attempt.outputArrays, errorSlot + 1);
        nodeOutputs.set(node.id, outputArrays);
        executed.add(node.id);

        results.push({
          nodeId: node.id,
          nodeType: node.type,
          status: 'success',
          input: flatInput,
          output: flattenOutputs(outputArrays),
          attempts: attempt.attempts,
          startedAt: nodeStartedAt,
          finishedAt: new Date().toISOString(),
        });

        enqueueTargets(
          workflow,
          node.id,
          trigger.id,
          queue,
          queued,
          executed,
          nodeOutputs,
        );
        continue;
      }

      const message = attempt.error?.message ?? 'Node execution failed';
      const errorItems = createErrorItems(flatInput, message, node.id, node.data.label);
      const errorOutputs = ensureOutputSlots([], errorSlot + 1);
      errorOutputs[errorSlot] = errorItems;
      nodeOutputs.set(node.id, errorOutputs);
      executed.add(node.id);

      results.push({
        nodeId: node.id,
        nodeType: node.type,
        status: 'error',
        input: flatInput,
        output: errorItems,
        error: message,
        attempts: attempt.attempts,
        startedAt: nodeStartedAt,
        finishedAt: new Date().toISOString(),
      });

      if (settings.continueOnFail) {
        enqueueTargets(
          workflow,
          node.id,
          trigger.id,
          queue,
          queued,
          executed,
          nodeOutputs,
          'error',
        );
        continue;
      }

      throw new Error(`Node "${node.data.label}" failed: ${message}`);
    }
  }
}

export async function executeWorkflow(
  workflow: IWorkflow,
  options?: IWorkflowExecuteOptions,
): Promise<IWorkflowExecution> {
  const validationErrors = validateWorkflow(workflow);
  if (validationErrors.length > 0) {
    throw new Error(validationErrors.join('; '));
  }

  const dryRun = Boolean(options?.dryRun);
  const resolvedOptions: IWorkflowExecuteOptions | undefined = dryRun
    ? {
        ...options,
        dryRun: true,
        httpStrict: true,
        httpIntercept: options?.httpIntercept ?? createDryRunIntercept(),
      }
    : options;

  const executionId = crypto.randomUUID();
  const startedAt = new Date().toISOString();
  const results: INodeExecutionResult[] = [];
  const nodeOutputs = new Map<string, INodeExecutionData[][]>();
  const outboundLog: OutboundHttpCall[] = resolvedOptions?.outboundLog ?? [];

  try {
    await runWithHttpRuntime(
      {
        intercept: resolvedOptions?.httpIntercept,
        strict: resolvedOptions?.httpStrict ?? false,
        outbound: outboundLog,
      },
      async () => {
        await runWorkflowGraph(workflow, resolvedOptions, results, nodeOutputs);
      },
    );

    return {
      id: executionId,
      workflowId: workflow.id,
      status: 'success',
      results,
      startedAt,
      finishedAt: new Date().toISOString(),
      outbound: outboundLog.length > 0 ? [...outboundLog] : undefined,
      dryRun: dryRun || undefined,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      id: executionId,
      workflowId: workflow.id,
      status: 'error',
      results,
      startedAt,
      finishedAt: new Date().toISOString(),
      error: message,
      outbound: outboundLog.length > 0 ? [...outboundLog] : undefined,
      dryRun: dryRun || undefined,
    };
  }
}
