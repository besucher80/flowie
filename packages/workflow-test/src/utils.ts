import type { IWorkflow, IWorkflowNode } from '@n8n-rebuild/shared';

/** Resolve a node by id, label, type, or partial label/type match. */
export function resolveNodeRef(workflow: IWorkflow, ref: string): IWorkflowNode {
  const needle = ref.trim();
  if (!needle) throw new Error('Empty node reference');

  const byId = workflow.nodes.find((n) => n.id === needle);
  if (byId) return byId;

  const lower = needle.toLowerCase();
  const byLabel = workflow.nodes.find((n) => n.data.label.toLowerCase() === lower);
  if (byLabel) return byLabel;

  const byType = workflow.nodes.find((n) => n.type.toLowerCase() === lower);
  if (byType) return byType;

  const byTypePartial = workflow.nodes.find((n) => n.type.toLowerCase().includes(lower));
  if (byTypePartial) return byTypePartial;

  const byLabelPartial = workflow.nodes.find((n) =>
    n.data.label.toLowerCase().includes(lower),
  );
  if (byLabelPartial) return byLabelPartial;

  throw new Error(
    `Node not found for ref "${ref}". Available: ${workflow.nodes
      .map((n) => `${n.id} (${n.type} / "${n.data.label}")`)
      .join(', ')}`,
  );
}

export function deepContains(actual: unknown, expected: unknown): boolean {
  if (expected === null || typeof expected !== 'object') {
    if (typeof expected === 'string' && typeof actual === 'string') {
      return actual.includes(expected);
    }
    return actual === expected;
  }

  if (Array.isArray(expected)) {
    if (!Array.isArray(actual)) return false;
    return expected.every((expItem) => actual.some((actItem) => deepContains(actItem, expItem)));
  }

  if (actual === null || typeof actual !== 'object' || Array.isArray(actual)) {
    return false;
  }

  const actualObj = actual as Record<string, unknown>;
  for (const [key, value] of Object.entries(expected as Record<string, unknown>)) {
    if (!(key in actualObj) || !deepContains(actualObj[key], value)) {
      return false;
    }
  }
  return true;
}

export function parseBodyJson(body?: string): unknown {
  if (body == null || body === '') return undefined;
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return body;
  }
}
