<script setup lang="ts">
import { Background } from '@vue-flow/background';
import { Controls } from '@vue-flow/controls';
import {
  VueFlow,
  useVueFlow,
  type Connection,
  type Edge,
  type EdgeChange,
  type NodeComponent,
  type NodeMouseEvent,
  type NodeTypesObject,
} from '@vue-flow/core';
import { storeToRefs } from 'pinia';
import { computed, markRaw, onMounted } from 'vue';
import { useUiStore } from '../stores/ui';
import { useWorkflowStore } from '../stores/workflow';
import { usePermissions } from '../composables/usePermissions';
import WorkflowNode from './WorkflowNode.vue';
import '@vue-flow/core/dist/style.css';
import '@vue-flow/core/dist/theme-default.css';
import '@vue-flow/controls/dist/style.css';

const FLOW_ID = 'workflow-canvas';

const store = useWorkflowStore();
const uiStore = useUiStore();
const { nodes, edges, lastExecution } = storeToRefs(store);
const { canEdit } = usePermissions();
const { screenToFlowCoordinate, onConnect: onFlowConnect } = useVueFlow({ id: FLOW_ID });

const nodeTypes: NodeTypesObject = {
  workflow: markRaw(WorkflowNode) as NodeComponent,
};

const displayEdges = computed<Edge[]>(() => {
  const successSources = new Set(
    (lastExecution.value?.results ?? [])
      .filter((r) => r.status === 'success')
      .map((r) => r.nodeId),
  );

  return edges.value.map((edge) => {
    const success = successSources.has(edge.source);
    const itemCount =
      lastExecution.value?.results.find((r) => r.nodeId === edge.source)?.output.length ?? 0;

    return {
      ...edge,
      animated: false,
      style: success
        ? { stroke: '#32d583', strokeWidth: 2.5 }
        : { stroke: '#5a5a5a', strokeWidth: 2 },
      label: success && itemCount > 0 ? `${itemCount} item${itemCount === 1 ? '' : 's'}` : undefined,
      labelStyle: success ? { fill: '#9ca3af', fontSize: 10, fontWeight: 500 } : undefined,
      labelBgStyle: success ? { fill: '#1a1a1a', fillOpacity: 0.9 } : undefined,
      labelBgPadding: [4, 6] as [number, number],
      labelBgBorderRadius: 4,
    };
  });
});

onFlowConnect((connection: Connection) => {
  if (!canEdit.value) return;
  edges.value = [
    ...edges.value,
    {
      ...connection,
      id: crypto.randomUUID(),
      animated: true,
    },
  ];
});

function onEdgesChange(changes: EdgeChange[]) {
  if (!canEdit.value) return;

  let next = [...edges.value];
  for (const change of changes) {
    if (change.type === 'remove') {
      next = next.filter((edge) => edge.id !== change.id);
    }
  }
  edges.value = next;
}

function onDragOver(event: DragEvent) {
  if (!canEdit.value) return;
  event.preventDefault();
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'copy';
  }
}

function onDrop(event: DragEvent) {
  event.preventDefault();
  if (!canEdit.value) return;

  const nodeTypeName =
    event.dataTransfer?.getData('application/vueflow') ||
    event.dataTransfer?.getData('text/plain');

  if (!nodeTypeName) return;

  const nodeType = store.nodeTypes.find((n) => n.name === nodeTypeName);
  if (!nodeType) return;

  const position = screenToFlowCoordinate({
    x: event.clientX,
    y: event.clientY,
  });

  // Update Pinia only — v-model:nodes syncs Vue Flow (avoid addNodes double-insert)
  store.addNode(nodeType, position);
  uiStore.closePalette();
}

function onNodeClick(event: NodeMouseEvent) {
  store.selectNode(event.node.id);
}

function onPaneClick() {
  store.selectNode(null);
  if (uiStore.paletteOpen) uiStore.closePalette();
}

onMounted(() => {
  store.loadNodeTypes();
});
</script>

<template>
  <div class="canvas" :class="{ 'canvas--readonly': !canEdit }">
    <VueFlow
      :id="FLOW_ID"
      v-model:nodes="nodes"
      :edges="displayEdges"
      :node-types="nodeTypes"
      :default-viewport="{ zoom: 1, x: 0, y: 0 }"
      :nodes-draggable="canEdit"
      :nodes-connectable="canEdit"
      :edges-updatable="canEdit"
      :elements-selectable="true"
      :delete-key-code="canEdit ? 'Backspace' : null"
      fit-view-on-init
      @dragover="onDragOver"
      @drop="onDrop"
      @node-click="onNodeClick"
      @pane-click="onPaneClick"
      @edges-change="onEdgesChange"
    >
      <Background variant="dots" pattern-color="#3a3a3a" :gap="20" :size="1.15" />
      <Controls position="bottom-left" :show-interactive="false" />
    </VueFlow>
  </div>
</template>

<style scoped>
.canvas {
  flex: 1;
  min-width: 0;
  min-height: 0;
  height: 100%;
  background: var(--n8n-canvas);
}

.canvas :deep(.vue-flow) {
  width: 100%;
  height: 100%;
  background: var(--n8n-canvas);
}

.canvas :deep(.vue-flow__controls) {
  bottom: 18px;
  left: 16px;
  box-shadow: none;
  border: 1px solid #333;
  border-radius: 8px;
  overflow: hidden;
  background: #1e1e1e;
}

.canvas :deep(.vue-flow__controls-button) {
  background: transparent;
  border: none;
  border-bottom: 1px solid #333;
  fill: #c5c5c5;
  width: 28px;
  height: 28px;
}

.canvas :deep(.vue-flow__edge-path) {
  stroke-linecap: round;
}

.canvas :deep(.vue-flow__connection-path) {
  stroke: #32d583;
}

.canvas :deep(.vue-flow__controls-button:hover) {
  background: var(--n8n-bg-elevated);
}

.canvas :deep(.vue-flow__controls-button:last-child) {
  border-bottom: none;
}

.canvas--readonly :deep(.vue-flow__pane) {
  cursor: default;
}

.canvas :deep(.vue-flow__attribution) {
  display: none;
}
</style>
