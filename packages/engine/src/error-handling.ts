import type { INodeExecutionData, INodeSettings, INodeType } from '@n8n-rebuild/shared';
import type { IExecuteFunctions } from '@n8n-rebuild/shared';

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function getNodeSettings(settings?: INodeSettings): Required<INodeSettings> {
  return {
    retryOnFail: settings?.retryOnFail ?? false,
    maxRetries: settings?.maxRetries ?? 3,
    waitBetweenRetriesMs: settings?.waitBetweenRetriesMs ?? 1000,
    continueOnFail: settings?.continueOnFail ?? false,
  };
}

export function createErrorItems(
  inputData: INodeExecutionData[],
  errorMessage: string,
  nodeId: string,
  nodeLabel: string,
): INodeExecutionData[] {
  if (inputData.length === 0) {
    return [
      {
        json: {
          _error: errorMessage,
          _failedNodeId: nodeId,
          _failedNodeLabel: nodeLabel,
        },
      },
    ];
  }

  return inputData.map((item) => ({
    json: {
      ...item.json,
      _error: errorMessage,
      _failedNodeId: nodeId,
      _failedNodeLabel: nodeLabel,
    },
    ...(item.binary ? { binary: item.binary } : {}),
  }));
}

export interface NodeExecutionAttempt {
  success: boolean;
  outputArrays?: INodeExecutionData[][];
  error?: Error;
  attempts: number;
}

export async function executeNodeWithRetry(
  nodeType: INodeType,
  context: IExecuteFunctions,
  settings?: INodeSettings,
): Promise<NodeExecutionAttempt> {
  const resolved = getNodeSettings(settings);
  const maxAttempts = resolved.retryOnFail ? resolved.maxRetries + 1 : 1;

  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      if (attempt > 1) {
        await sleep(resolved.waitBetweenRetriesMs);
      }

      const outputArrays = await nodeType.execute(context);
      return { success: true, outputArrays, attempts: attempt };
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt >= maxAttempts) break;
    }
  }

  return {
    success: false,
    error: lastError ?? new Error('Unknown node error'),
    attempts: maxAttempts,
  };
}

export function getErrorOutputIndex(nodeTypeName: string, getNodeType: (name: string) => INodeType | undefined): number {
  const type = getNodeType(nodeTypeName);
  return type?.description.outputs.length ?? 1;
}

export function ensureOutputSlots(
  outputs: INodeExecutionData[][],
  slotCount: number,
): INodeExecutionData[][] {
  const result = outputs.map((output) => [...output]);
  while (result.length < slotCount) {
    result.push([]);
  }
  return result;
}
