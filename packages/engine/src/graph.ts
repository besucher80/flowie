import type { IWorkflow, IWorkflowConnection, IWorkflowNode } from '@n8n-rebuild/shared';

export function findTriggerNodes(workflow: IWorkflow): IWorkflowNode[] {
  return workflow.nodes.filter((node) => {
    const type = node.type;
    return type === 'manualTrigger' || type.endsWith('Trigger');
  });
}

export function getOutgoingConnections(
  workflow: IWorkflow,
  nodeId: string,
): IWorkflowConnection[] {
  return workflow.connections.filter((c) => c.source === nodeId);
}

export function getIncomingConnections(
  workflow: IWorkflow,
  nodeId: string,
): IWorkflowConnection[] {
  return workflow.connections.filter((c) => c.target === nodeId);
}

export function topologicalOrder(workflow: IWorkflow, startNodeId: string): IWorkflowNode[] {
  const visited = new Set<string>();
  const order: IWorkflowNode[] = [];

  function visit(nodeId: string) {
    if (visited.has(nodeId)) return;
    visited.add(nodeId);

    const node = workflow.nodes.find((n) => n.id === nodeId);
    if (!node) return;

    order.push(node);

    for (const conn of getOutgoingConnections(workflow, nodeId)) {
      visit(conn.target);
    }
  }

  visit(startNodeId);
  return order;
}

export function validateWorkflow(workflow: IWorkflow): string[] {
  const errors: string[] = [];

  if (workflow.nodes.length === 0) {
    errors.push('Workflow has no nodes');
  }

  const triggers = findTriggerNodes(workflow);
  if (triggers.length === 0) {
    errors.push('Workflow needs at least one trigger node');
  }

  for (const conn of workflow.connections) {
    const sourceExists = workflow.nodes.some((n) => n.id === conn.source);
    const targetExists = workflow.nodes.some((n) => n.id === conn.target);
    if (!sourceExists) errors.push(`Connection source not found: ${conn.source}`);
    if (!targetExists) errors.push(`Connection target not found: ${conn.target}`);
  }

  return errors;
}
