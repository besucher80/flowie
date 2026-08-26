<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { storeToRefs } from 'pinia';
import { useUiStore } from '../stores/ui';
import { useWorkflowStore } from '../stores/workflow';
import { usePermissions } from '../composables/usePermissions';
import type { NodeTypeDescription } from '../types';

defineEmits<{ close: [] }>();

const store = useWorkflowStore();
const uiStore = useUiStore();
const { nodeTypes } = storeToRefs(store);
const { canEdit } = usePermissions();

const search = ref('');
const searchInput = ref<HTMLInputElement | null>(null);

const GROUP_ORDER = ['trigger', 'transform', 'output', 'ai'] as const;
const GROUP_LABELS: Record<string, string> = {
  trigger: 'Triggers',
  transform: 'Transform & Flow',
  output: 'Integrations & Output',
  ai: 'AI',
};

let didDrag = false;

onMounted(async () => {
  await nextTick();
  searchInput.value?.focus();
});

const filteredNodes = computed(() => {
  const q = search.value.trim().toLowerCase();
  if (!q) return nodeTypes.value;

  return nodeTypes.value.filter((node) => {
    const haystack = [
      node.name,
      node.displayName,
      node.description ?? '',
      ...node.group,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
});

const groupedNodes = computed(() => {
  const buckets = new Map<string, NodeTypeDescription[]>();

  for (const node of filteredNodes.value) {
    const key = node.group[0] ?? 'other';
    const list = buckets.get(key) ?? [];
    list.push(node);
    buckets.set(key, list);
  }

  for (const list of buckets.values()) {
    list.sort((a, b) => a.displayName.localeCompare(b.displayName));
  }

  const orderedKeys = [
    ...GROUP_ORDER.filter((key) => buckets.has(key)),
    ...[...buckets.keys()].filter((key) => !(GROUP_ORDER as readonly string[]).includes(key)).sort(),
  ];

  return orderedKeys.map((key) => ({
    key,
    label: GROUP_LABELS[key] ?? key,
    nodes: buckets.get(key) ?? [],
  }));
});

function groupLabel(key: string): string {
  return GROUP_LABELS[key] ?? key;
}

function onDragStart(event: DragEvent, nodeTypeName: string) {
  if (!canEdit.value) {
    event.preventDefault();
    return;
  }
  if (!event.dataTransfer) return;
  didDrag = true;
  event.dataTransfer.setData('application/vueflow', nodeTypeName);
  event.dataTransfer.setData('text/plain', nodeTypeName);
  event.dataTransfer.effectAllowed = 'copy';
}

function onDragEnd() {
  window.setTimeout(() => {
    didDrag = false;
  }, 150);
}

function addAtCenter(nodeType: NodeTypeDescription) {
  if (!canEdit.value || didDrag) return;
  const offset = store.nodes.length * 24;
  store.addNode(nodeType, { x: 180 + offset, y: 120 + offset });
  uiStore.closePalette();
}
</script>

<template>
  <aside class="palette" :class="{ 'palette--readonly': !canEdit }">
    <div class="palette__header">
      <h2 class="palette__title">Nodes</h2>
      <button type="button" class="palette__close" aria-label="Close" @click="$emit('close')">
        ×
      </button>
    </div>

    <input
      ref="searchInput"
      v-model="search"
      class="palette__search"
      type="search"
      placeholder="Search nodes…"
      aria-label="Search nodes"
    />

    <p class="palette__hint">
      {{
        canEdit
          ? 'Drag onto canvas, or click to add'
          : 'View-only — editing disabled for viewer role'
      }}
      <span class="palette__count">{{ filteredNodes.length }}</span>
    </p>

    <p v-if="filteredNodes.length === 0" class="palette__empty">No nodes match “{{ search }}”.</p>

    <div v-else class="palette__groups">
      <section v-for="group in groupedNodes" :key="group.key" class="palette__section">
        <h3 class="palette__section-title">
          {{ group.label }}
          <span class="palette__section-count">{{ group.nodes.length }}</span>
        </h3>
        <ul class="palette__list">
          <li
            v-for="nodeType in group.nodes"
            :key="nodeType.name"
            class="palette__item"
            :draggable="canEdit"
            :title="nodeType.description"
            @dragstart="onDragStart($event, nodeType.name)"
            @dragend="onDragEnd"
            @click="addAtCenter(nodeType)"
          >
            <span class="palette__icon" :data-type="nodeType.name">{{
              nodeType.displayName.slice(0, 1)
            }}</span>
            <span class="palette__text">
              <span class="palette__name">{{ nodeType.displayName }}</span>
              <span class="palette__group">{{ groupLabel(nodeType.group[0] ?? 'other') }}</span>
            </span>
          </li>
        </ul>
      </section>
    </div>
  </aside>
</template>

<style scoped>
.palette {
  width: 220px;
  padding: 12px;
  background: var(--n8n-bg-panel);
  border-right: 1px solid var(--n8n-border);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.palette__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
  flex-shrink: 0;
}

.palette__title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}

.palette__close {
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--n8n-text-muted);
  font-size: 18px;
}

.palette__close:hover {
  background: var(--n8n-bg-elevated);
  color: var(--n8n-text);
}

.palette__search {
  width: 100%;
  box-sizing: border-box;
  margin-bottom: 8px;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--n8n-border);
  background: var(--n8n-bg-input);
  color: var(--n8n-text);
  font-size: 13px;
  flex-shrink: 0;
}

.palette__hint {
  margin: 0 0 12px;
  font-size: 11px;
  color: var(--n8n-text-dim);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-shrink: 0;
}

.palette__count,
.palette__section-count {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--n8n-bg);
  color: var(--n8n-text-dim);
}

.palette__empty {
  margin: 0;
  font-size: 12px;
  color: var(--n8n-text-muted);
}

.palette__groups {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-height: 0;
}

.palette__section-title {
  margin: 0 0 8px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--n8n-text-dim);
  display: flex;
  align-items: center;
  gap: 8px;
}

.palette__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.palette__item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--n8n-bg-elevated);
  border: 1px solid var(--n8n-border);
  cursor: grab;
  transition: border-color 0.15s;
  user-select: none;
}

.palette__item:hover {
  border-color: var(--n8n-border-strong);
}

.palette__item:active {
  cursor: grabbing;
}

.palette--readonly .palette__item {
  cursor: default;
  opacity: 0.75;
}

.palette__icon {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: #333;
  color: white;
  display: grid;
  place-items: center;
  font-size: 12px;
  font-weight: 700;
  flex-shrink: 0;
  pointer-events: none;
}

.palette__icon[data-type='manualTrigger'],
.palette__icon[data-type='webhookTrigger'],
.palette__icon[data-type='cronTrigger'],
.palette__icon[data-type='errorTrigger'] {
  background: #16a34a;
}

.palette__icon[data-type='httpRequest'] {
  background: #2563eb;
}

.palette__icon[data-type='set'] {
  background: #d97706;
}

.palette__icon[data-type='if'],
.palette__icon[data-type='switch'] {
  background: #db2777;
}

.palette__text {
  min-width: 0;
  pointer-events: none;
}

.palette__name {
  display: block;
  font-size: 13px;
  font-weight: 500;
}

.palette__group {
  display: block;
  font-size: 10px;
  color: var(--n8n-text-dim);
  margin-top: 2px;
}
</style>
