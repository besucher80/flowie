<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { useUiStore } from '../stores/ui';
import { useWorkflowStore } from '../stores/workflow';
import { usePermissions } from '../composables/usePermissions';
import type { NodeExecutionResult } from '../types';

const store = useWorkflowStore();
const uiStore = useUiStore();
const { canRunWorkflow, canEdit } = usePermissions();
const { lastExecution, running, currentWorkflow, selectedNodeId, nodes } = storeToRefs(store);
const { drawerOpen, dryRunMode } = storeToRefs(uiStore);

const selectedResultId = ref<string | null>(null);
const chatDraft = ref('');

const selectedResult = computed(() => {
  if (!lastExecution.value) return null;
  const id = selectedResultId.value;
  if (!id) return lastExecution.value.results[0] ?? null;
  return lastExecution.value.results.find((r) => r.nodeId === id) ?? null;
});

watch(lastExecution, (exec) => {
  selectedResultId.value = exec?.results[0]?.nodeId ?? null;
  if (exec) uiStore.drawerOpen = true;
});

function formatOutput(result: NodeExecutionResult): string {
  const summarized = result.output.map((item) => {
    const output: Record<string, unknown> = { json: item.json };
    if (item.binary) {
      output.binary = Object.fromEntries(
        Object.entries(item.binary).map(([key, value]) => [
          key,
          {
            mimeType: value.mimeType,
            fileName: value.fileName,
            fileSize: value.fileSize,
            storage: value.storage ?? 'inline',
            storageKey: value.storageKey,
          },
        ]),
      );
    }
    return output;
  });
  return JSON.stringify(summarized, null, 2);
}

function logMessages(result: NodeExecutionResult): string[] {
  return result.output
    .map((item) => item.json?._log)
    .filter((value): value is string => typeof value === 'string' && value.length > 0);
}

function itemCount(result: NodeExecutionResult): string {
  const n = result.output.length;
  return `${n} item${n === 1 ? '' : 's'}`;
}

function nodeLabel(nodeId: string, fallback: string): string {
  return nodes.value.find((node) => node.id === nodeId)?.data.label ?? fallback;
}

const logsTitle = computed(() => {
  if (!selectedResult.value) return 'Latest Logs';
  const name = nodeLabel(selectedResult.value.nodeId, selectedResult.value.nodeType);
  return `Latest Logs from ${name} node`;
});

function durationLabel(_result: NodeExecutionResult): string {
  return '—';
}

function startedAtLabel(): string {
  const raw = lastExecution.value?.finishedAt;
  if (!raw) return '';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return `Started at ${date.toLocaleTimeString()}`;
}

async function runTest() {
  await store.runWorkflow();
}

function deleteSelected() {
  if (!canEdit.value) return;
  store.deleteSelectedNode();
}
</script>

<template>
  <div class="drawer-wrap" :class="{ 'drawer-wrap--closed': !drawerOpen }">
    <div class="drawer-cta">
      <button
        v-if="canRunWorkflow"
        type="button"
        class="drawer-cta__test"
        :disabled="!currentWorkflow || running"
        @click="runTest"
      >
        {{ running ? 'Running…' : dryRunMode ? 'Dry-run workflow' : 'Test workflow' }}
      </button>
      <button type="button" class="drawer-cta__hide" @click="uiStore.toggleDrawer()">
        {{ drawerOpen ? 'Hide chat' : 'Show chat' }}
      </button>
      <button
        v-if="canEdit"
        type="button"
        class="drawer-cta__trash"
        title="Delete selected node"
        :disabled="!selectedNodeId"
        @click="deleteSelected"
      >
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M5 7h14M10 7V5h4v2M8 7v12a1 1 0 001 1h6a1 1 0 001-1V7" stroke-linecap="round" />
        </svg>
      </button>
    </div>

    <section v-if="drawerOpen" class="drawer">
      <div class="drawer__chat">
        <div class="drawer__chat-header">
          <span>Chat</span>
          <span class="drawer__chat-session">{{ currentWorkflow?.name ?? 'Session' }}</span>
        </div>
        <div class="drawer__chat-body">
          <p class="drawer__chat-hint">
            Chat trigger coming soon — use <strong>Test workflow</strong> to run manually.
          </p>
        </div>
        <form class="drawer__chat-form" @submit.prevent>
          <input
            v-model="chatDraft"
            class="drawer__chat-input"
            placeholder="Type a message, or press 'up' arrow for previous one."
            disabled
          />
          <button type="submit" class="drawer__chat-send" disabled aria-label="Send">→</button>
        </form>
      </div>

      <div class="drawer__logs">
        <div class="drawer__logs-header">
          <span>{{ logsTitle }}</span>
          <span v-if="lastExecution?.dryRun" class="drawer__badge drawer__badge--dry">dry-run</span>
          <span v-if="lastExecution" class="drawer__badge" :class="`drawer__badge--${lastExecution.status}`">
            {{ lastExecution.status }}
          </span>
        </div>

        <div v-if="!lastExecution" class="drawer__empty">
          Run a workflow to see results here.
        </div>

        <div v-else class="drawer__logs-body">
          <ul class="drawer__node-list">
            <li
              v-for="result in lastExecution.results"
              :key="result.nodeId"
              class="drawer__node-item"
              :class="{ 'drawer__node-item--active': selectedResult?.nodeId === result.nodeId }"
            >
              <button type="button" class="drawer__node-btn" @click="selectedResultId = result.nodeId">
                <span class="drawer__node-status" :class="`drawer__node-status--${result.status}`">
                  {{ result.status === 'success' ? '✓' : result.status === 'error' ? '!' : '' }}
                </span>
                <span class="drawer__node-name">{{ nodeLabel(result.nodeId, result.nodeType) }}</span>
                <span class="drawer__node-meta">{{ itemCount(result) }}</span>
              </button>
            </li>
          </ul>

          <div v-if="selectedResult" class="drawer__detail">
            <div class="drawer__detail-meta">
              <span>{{ durationLabel(selectedResult) }}</span>
              <span>{{ startedAtLabel() }}</span>
            </div>
            <p v-if="selectedResult.error" class="drawer__error">{{ selectedResult.error }}</p>
            <div v-if="logMessages(selectedResult).length" class="drawer__logs-messages">
              <div
                v-for="(line, index) in logMessages(selectedResult)"
                :key="index"
                class="drawer__log-line"
              >
                {{ line }}
              </div>
            </div>
            <pre class="drawer__json">{{ formatOutput(selectedResult) }}</pre>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.drawer-wrap {
  position: relative;
  flex-shrink: 0;
  z-index: 15;
}

.drawer-cta {
  position: absolute;
  left: 50%;
  top: 0;
  transform: translate(-50%, -50%);
  display: flex;
  align-items: center;
  gap: 10px;
  z-index: 16;
}

.drawer-wrap--closed .drawer-cta {
  bottom: 18px;
  top: auto;
  transform: translateX(-50%);
}

.drawer-cta__test {
  border: none;
  border-radius: 999px;
  padding: 11px 18px;
  background: var(--n8n-cta);
  color: white;
  font-weight: 600;
  font-size: 13px;
  box-shadow: 0 10px 24px rgba(255, 109, 90, 0.28);
}

.drawer-cta__dry {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border-radius: 999px;
  border: 1px solid #3a3a3a;
  background: #1e1e1e;
  font-size: 12px;
  color: var(--n8n-text-muted);
  cursor: pointer;
  user-select: none;
}

.drawer-cta__dry input {
  accent-color: var(--n8n-cta);
}

.drawer-cta__test:hover:not(:disabled) {
  background: var(--n8n-cta-hover);
}

.drawer-cta__test:disabled {
  opacity: 0.55;
}

.drawer-cta__hide {
  border: 1px solid #4a4a4a;
  border-radius: 999px;
  padding: 10px 16px;
  background: #1a1a1a;
  color: var(--n8n-text);
  font-size: 13px;
  font-weight: 500;
}

.drawer-cta__hide:hover {
  background: #242424;
}

.drawer-cta__trash {
  width: 38px;
  height: 38px;
  border: none;
  border-radius: 999px;
  background: #ee4f4f;
  color: white;
  display: grid;
  place-items: center;
  box-shadow: 0 8px 18px rgba(238, 79, 79, 0.35);
}

.drawer-cta__trash:hover:not(:disabled) {
  background: #dc3b3b;
}

.drawer-cta__trash:disabled {
  opacity: 0.35;
}

.drawer {
  display: grid;
  grid-template-columns: minmax(240px, 1fr) minmax(360px, 1.4fr);
  height: var(--n8n-drawer-height);
  min-height: 220px;
  border-top: 1px solid var(--n8n-border);
  background: var(--n8n-bg-panel);
}

.drawer__chat,
.drawer__logs {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.drawer__chat {
  border-right: 1px solid var(--n8n-border);
}

.drawer__chat-header,
.drawer__logs-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 16px;
  font-size: 13px;
  font-weight: 600;
  border-bottom: 1px solid var(--n8n-border);
}

.drawer__chat-session {
  font-size: 11px;
  font-weight: 400;
  color: var(--n8n-text-dim);
}

.drawer__chat-body {
  flex: 1;
  padding: 16px;
  overflow: auto;
}

.drawer__chat-hint {
  margin: 0;
  font-size: 13px;
  color: var(--n8n-text-muted);
  line-height: 1.5;
}

.drawer__chat-form {
  display: flex;
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid var(--n8n-border);
}

.drawer__chat-input {
  flex: 1;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--n8n-border);
  background: var(--n8n-bg-input);
  color: var(--n8n-text);
  font-size: 13px;
}

.drawer__chat-send {
  width: 40px;
  border: none;
  border-radius: 8px;
  background: var(--n8n-bg-elevated);
  color: var(--n8n-text-muted);
}

.drawer__empty {
  padding: 16px;
  font-size: 13px;
  color: var(--n8n-text-muted);
}

.drawer__logs-body {
  flex: 1;
  display: grid;
  grid-template-columns: 200px 1fr;
  min-height: 0;
}

.drawer__node-list {
  list-style: none;
  margin: 0;
  padding: 8px;
  overflow: auto;
  border-right: 1px solid var(--n8n-border);
}

.drawer__node-btn {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  text-align: left;
  font-size: 12px;
}

.drawer__node-item--active .drawer__node-btn {
  border-color: #7c5cff;
  background: rgba(124, 92, 255, 0.16);
}

.drawer__node-status {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--n8n-text-dim);
  flex-shrink: 0;
  display: grid;
  place-items: center;
  font-size: 9px;
  font-weight: 800;
  color: #07351f;
}

.drawer__node-status--success {
  background: var(--n8n-success);
}

.drawer__node-status--error {
  background: var(--n8n-danger);
  color: white;
}

.drawer__node-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.drawer__node-meta {
  color: var(--n8n-text-dim);
  font-size: 10px;
}

.drawer__detail {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 12px;
  overflow: auto;
}

.drawer__detail-meta {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--n8n-text-dim);
  margin-bottom: 8px;
}

.drawer__error {
  margin: 0 0 8px;
  color: var(--n8n-danger);
  font-size: 12px;
}

.drawer__logs-messages {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 10px;
}

.drawer__log-line {
  padding: 8px 10px;
  border-radius: 6px;
  border-left: 3px solid var(--n8n-success);
  background: rgba(76, 240, 157, 0.08);
  color: var(--n8n-text);
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  line-height: 1.4;
  white-space: pre-wrap;
  word-break: break-word;
}

.drawer__json {
  margin: 0;
  padding: 12px;
  border-radius: 8px;
  background: var(--n8n-bg);
  color: #f5d76e;
  font-size: 11px;
  line-height: 1.45;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
}

.drawer__badge {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 999px;
  font-weight: 500;
}

.drawer__badge--success {
  background: var(--n8n-success-dim);
  color: var(--n8n-success);
}

.drawer__badge--error {
  background: rgba(248, 113, 113, 0.15);
  color: var(--n8n-danger);
}

.drawer__badge--dry {
  background: rgba(124, 58, 237, 0.15);
  color: #a78bfa;
}

@media (max-width: 900px) {
  .drawer {
    grid-template-columns: 1fr;
    height: auto;
    max-height: 50vh;
  }

  .drawer__chat {
    display: none;
  }

  .drawer__logs-body {
    grid-template-columns: 1fr;
  }
}
</style>
