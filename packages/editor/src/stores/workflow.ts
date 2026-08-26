import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { Node as FlowNode } from '@vue-flow/core';
import { api } from '../api/client';
import { useUiStore } from './ui';
import type {
  NodeSettings,
  NodeTypeDescription,
  WorkflowConnectionDto,
  WorkflowDto,
  WorkflowExecution,
  WorkflowNodeDto,
} from '../types';

type FlowNodeData = {
  label: string;
  nodeType: string;
  parameters: Record<string, unknown>;
  settings: NodeSettings;
};

type FlowNodeLike = {
  id: string;
  type: 'workflow';
  position: { x: number; y: number };
  data: FlowNodeData;
};

type FlowEdgeLike = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  animated?: boolean;
};

function toFlowNodes(workflow: WorkflowDto): FlowNodeLike[] {
  return workflow.nodes.map((node) => ({
    id: node.id,
    type: 'workflow',
    position: node.position,
    data: {
      label: node.data.label,
      nodeType: node.type,
      parameters: node.data.parameters,
      settings: node.data.settings ?? {},
    },
  }));
}

function toFlowEdges(workflow: WorkflowDto): FlowEdgeLike[] {
  return workflow.connections.map((conn) => ({
    id: conn.id,
    source: conn.source,
    target: conn.target,
    sourceHandle: conn.sourceHandle,
    targetHandle: conn.targetHandle,
    animated: true,
  }));
}

function fromFlowNodes(flowNodes: FlowNodeLike[]): WorkflowNodeDto[] {
  return flowNodes.map((node) => ({
    id: node.id,
    type: node.data.nodeType,
    position: node.position,
    data: {
      label: node.data.label,
      parameters: node.data.parameters,
      settings: node.data.settings,
    },
  }));
}

function fromFlowEdges(flowEdges: FlowEdgeLike[]): WorkflowConnectionDto[] {
  return flowEdges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    ...(edge.sourceHandle != null && edge.sourceHandle !== ''
      ? { sourceHandle: String(edge.sourceHandle) }
      : {}),
    ...(edge.targetHandle != null && edge.targetHandle !== ''
      ? { targetHandle: String(edge.targetHandle) }
      : {}),
  }));
}

export const useWorkflowStore = defineStore('workflow', () => {
  const workflows = ref<WorkflowDto[]>([]);
  const currentWorkflow = ref<WorkflowDto | null>(null);
  const nodeTypes = ref<NodeTypeDescription[]>([]);
  const nodes = ref<FlowNodeLike[]>([]);
  const edges = ref<FlowEdgeLike[]>([]);
  const lastExecution = ref<WorkflowExecution | null>(null);
  const selectedNodeId = ref<string | null>(null);
  const loading = ref(false);
  const saving = ref(false);
  const running = ref(false);
  const error = ref<string | null>(null);

  async function loadNodeTypes() {
    nodeTypes.value = await api.getNodes();
  }

  async function loadWorkflows(projectId?: string | null) {
    loading.value = true;
    error.value = null;
    try {
      workflows.value = await api.getWorkflows(projectId);
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e);
    } finally {
      loading.value = false;
    }
  }

  async function createWorkflow(name: string, projectId?: string | null) {
    const workflow = await api.createWorkflow({
      name,
      nodes: [],
      connections: [],
      projectId: projectId ?? null,
    });
    workflows.value.unshift(workflow);
    await selectWorkflow(workflow.id);
    return workflow;
  }

  async function deleteWorkflow(id: string) {
    error.value = null;
    try {
      await api.deleteWorkflow(id);
      workflows.value = workflows.value.filter((workflow) => workflow.id !== id);
      if (currentWorkflow.value?.id === id) {
        const next = workflows.value[0];
        if (next) {
          await selectWorkflow(next.id);
        } else {
          clearCanvas();
        }
      }
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e);
      throw e;
    }
  }

  async function selectWorkflow(id: string) {
    loading.value = true;
    error.value = null;
    try {
      const workflow = await api.getWorkflow(id);
      currentWorkflow.value = workflow;
      nodes.value = toFlowNodes(workflow);
      edges.value = toFlowEdges(workflow);
      lastExecution.value = null;
      selectedNodeId.value = null;
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e);
    } finally {
      loading.value = false;
    }
  }

  async function saveWorkflow() {
    if (!currentWorkflow.value) return;
    saving.value = true;
    error.value = null;
    try {
      const payload = {
        name: currentWorkflow.value.name,
        nodes: fromFlowNodes(nodes.value),
        connections: fromFlowEdges(edges.value),
        settings: currentWorkflow.value.settings ?? {},
      };
      const updated = await api.updateWorkflow(currentWorkflow.value.id, payload);
      currentWorkflow.value = updated;
      const idx = workflows.value.findIndex((w) => w.id === updated.id);
      if (idx >= 0) workflows.value[idx] = updated;
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e);
    } finally {
      saving.value = false;
    }
  }

  async function runWorkflow() {
    if (!currentWorkflow.value) return;
    running.value = true;
    error.value = null;
    try {
      await saveWorkflow();
      const dryRun = useUiStore().dryRunMode;
      lastExecution.value = await api.executeWorkflow(currentWorkflow.value.id, { dryRun });
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e);
    } finally {
      running.value = false;
    }
  }

  function addNode(
    nodeType: NodeTypeDescription,
    position: { x: number; y: number },
    addNodesFn?: (nodes: FlowNode[]) => void,
  ) {
    const id = crypto.randomUUID();
    const defaults: Record<string, unknown> = {};
    for (const prop of nodeType.properties) {
      if (prop.default !== undefined) defaults[prop.name] = prop.default;
    }

    const newNode: FlowNodeLike = {
      id,
      type: 'workflow',
      position,
      data: {
        label: nodeType.displayName,
        nodeType: nodeType.name,
        parameters: defaults,
        settings: {},
      },
    };

    if (addNodesFn) {
      addNodesFn([newNode as FlowNode]);
    } else {
      nodes.value = [...nodes.value, newNode];
    }
  }

  function selectNode(nodeId: string | null) {
    selectedNodeId.value = nodeId;
  }

  function deleteSelectedNode() {
    if (!selectedNodeId.value) return;
    const id = selectedNodeId.value;
    nodes.value = nodes.value.filter((node) => node.id !== id);
    edges.value = edges.value.filter((edge) => edge.source !== id && edge.target !== id);
    selectedNodeId.value = null;
  }

  function updateSelectedNodeParameter(name: string, value: unknown) {
    if (!selectedNodeId.value) return;

    nodes.value = nodes.value.map((node) => {
      if (node.id !== selectedNodeId.value) return node;
      return {
        ...node,
        data: {
          ...node.data,
          parameters: { ...node.data.parameters, [name]: value },
        },
      };
    });
  }

  function updateSelectedNodeSetting(name: string, value: unknown) {
    if (!selectedNodeId.value) return;

    nodes.value = nodes.value.map((node) => {
      if (node.id !== selectedNodeId.value) return node;
      return {
        ...node,
        data: {
          ...node.data,
          settings: { ...node.data.settings, [name]: value },
        },
      };
    });
  }

  function updateErrorWorkflowId(workflowId: string | null) {
    if (!currentWorkflow.value) return;
    currentWorkflow.value = {
      ...currentWorkflow.value,
      settings: {
        ...currentWorkflow.value.settings,
        errorWorkflowId: workflowId,
      },
    };
  }

  function clearCanvas() {
    currentWorkflow.value = null;
    nodes.value = [];
    edges.value = [];
    lastExecution.value = null;
    selectedNodeId.value = null;
  }

  function getSelectedNode(): FlowNodeLike | null {
    if (!selectedNodeId.value) return null;
    return nodes.value.find((n) => n.id === selectedNodeId.value) ?? null;
  }

  function getSelectedNodeType(): NodeTypeDescription | null {
    const node = getSelectedNode();
    if (!node) return null;
    return nodeTypes.value.find((t) => t.name === node.data.nodeType) ?? null;
  }

  return {
    workflows,
    currentWorkflow,
    nodeTypes,
    nodes,
    edges,
    lastExecution,
    selectedNodeId,
    loading,
    saving,
    running,
    error,
    loadNodeTypes,
    loadWorkflows,
    createWorkflow,
    deleteWorkflow,
    selectWorkflow,
    saveWorkflow,
    runWorkflow,
    addNode,
    selectNode,
    deleteSelectedNode,
    clearCanvas,
    updateSelectedNodeParameter,
    updateSelectedNodeSetting,
    updateErrorWorkflowId,
    getSelectedNode,
    getSelectedNodeType,
  };
});
