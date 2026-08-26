<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { api } from '../api/client';
import { useUiStore } from '../stores/ui';
import { useWorkflowStore } from '../stores/workflow';
import type { NodeExecutionResult } from '../types';

const store = useWorkflowStore();
const uiStore = useUiStore();
const { lastExecution, currentWorkflow } = storeToRefs(store);
const selectedResultId = ref<string | null>(null);
const saving = ref(false);
const saveMessage = ref<string | null>(null);
const saveError = ref<string | null>(null);

const selectedResult = computed(() => {
  if (!lastExecution.value) return null;
  const id = selectedResultId.value;
  if (!id) return lastExecution.value.results[0] ?? null;
  return lastExecution.value.results.find((r) => r.nodeId === id) ?? null;
});

watch(lastExecution, (exec) => {
  selectedResultId.value = exec?.results[0]?.nodeId ?? null;
  saveMessage.value = null;
  saveError.value = null;
});

function formatOutput(result: NodeExecutionResult): string {
  return JSON.stringify(
    result.output.map((item) => ({ json: item.json })),
    null,
    2,
  );
}

async function saveAsTestCase() {
  if (!currentWorkflow.value || !lastExecution.value) return;
  const defaultSlug = (currentWorkflow.value.name || 'workflow')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  const slug = window.prompt('Suite slug (folder under tests/workflows/)', defaultSlug);
  if (!slug) return;

  saving.value = true;
  saveError.value = null;
  saveMessage.value = null;
  try {
    const recorded = await api.recordWorkflowTest({
      slug,
      workflow: currentWorkflow.value,
      execution: lastExecution.value,
    });
    saveMessage.value = `Saved ${recorded.suitePath}`;
    uiStore.setTab('tests');
  } catch (e) {
    saveError.value = e instanceof Error ? e.message : String(e);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <section class="executions">
    <header class="executions__header">
      <div>
        <h2 class="executions__title">Executions</h2>
        <p class="executions__subtitle">
          {{ currentWorkflow?.name ?? 'No workflow' }} — latest run in this session
        </p>
      </div>
      <button
        v-if="lastExecution"
        type="button"
        class="executions__save"
        :disabled="saving"
        @click="saveAsTestCase"
      >
        {{ saving ? 'Saving…' : 'Save as test case' }}
      </button>
    </header>

    <p v-if="saveMessage" class="executions__flash executions__flash--ok">{{ saveMessage }}</p>
    <p v-if="saveError" class="executions__flash executions__flash--err">{{ saveError }}</p>

    <div v-if="!lastExecution" class="executions__empty">
      No execution yet. Switch to Editor and click <strong>Test workflow</strong>.
    </div>

    <div v-else class="executions__body">
      <aside class="executions__list-panel">
        <article class="executions__card executions__card--active">
          <div class="executions__card-top">
            <span class="executions__badge" :class="`executions__badge--${lastExecution.status}`">
              {{ lastExecution.status }}
            </span>
            <span class="executions__time">{{ lastExecution.finishedAt }}</span>
          </div>
          <p class="executions__id">{{ lastExecution.id }}</p>
          <p v-if="lastExecution.error" class="executions__error">{{ lastExecution.error }}</p>
          <p v-if="lastExecution.outbound?.length" class="executions__outbound">
            {{ lastExecution.outbound.length }} outbound HTTP call(s) recorded
          </p>
        </article>

        <h3 class="executions__section">Nodes</h3>
        <ul class="executions__nodes">
          <li v-for="result in lastExecution.results" :key="result.nodeId">
            <button
              type="button"
              class="executions__node-btn"
              :class="{ 'executions__node-btn--active': selectedResult?.nodeId === result.nodeId }"
              @click="selectedResultId = result.nodeId"
            >
              <span>{{ result.nodeType }}</span>
              <span class="executions__badge" :class="`executions__badge--${result.status}`">
                {{ result.status }}
              </span>
            </button>
          </li>
        </ul>
      </aside>

      <div v-if="selectedResult" class="executions__detail">
        <h3 class="executions__section">{{ selectedResult.nodeType }}</h3>
        <pre class="executions__json">{{ formatOutput(selectedResult) }}</pre>
      </div>
    </div>
  </section>
</template>

<style scoped>
.executions {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--n8n-canvas);
  overflow: hidden;
}

.executions__header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  padding: 20px 24px 12px;
  border-bottom: 1px solid var(--n8n-border);
}

.executions__title {
  margin: 0;
  font-size: 18px;
}

.executions__subtitle {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--n8n-text-muted);
}

.executions__save {
  border: 1px solid #7c3aed;
  background: rgba(124, 58, 237, 0.12);
  color: inherit;
  border-radius: 8px;
  padding: 8px 12px;
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;
}

.executions__save:disabled {
  opacity: 0.6;
  cursor: default;
}

.executions__flash {
  margin: 0;
  padding: 8px 24px;
  font-size: 13px;
}

.executions__flash--ok {
  color: var(--n8n-success);
}

.executions__flash--err {
  color: var(--n8n-danger);
}

.executions__empty {
  padding: 40px 24px;
  color: var(--n8n-text-muted);
  font-size: 14px;
}

.executions__body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 320px 1fr;
}

.executions__list-panel {
  padding: 16px;
  border-right: 1px solid var(--n8n-border);
  overflow: auto;
}

.executions__card {
  padding: 14px;
  border-radius: var(--n8n-radius);
  border: 1px solid var(--n8n-border);
  background: var(--n8n-bg-panel);
}

.executions__card--active {
  border-color: var(--n8n-success);
}

.executions__card-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.executions__id {
  margin: 8px 0 0;
  font-size: 11px;
  color: var(--n8n-text-dim);
  word-break: break-all;
}

.executions__error {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--n8n-danger);
}

.executions__outbound {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--n8n-text-muted);
}

.executions__section {
  margin: 16px 0 8px;
  font-size: 12px;
  color: var(--n8n-text-muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.executions__nodes {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.executions__node-btn {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--n8n-border);
  background: var(--n8n-bg-panel);
  color: inherit;
  font-size: 13px;
}

.executions__node-btn--active {
  border-color: #7c3aed;
  background: rgba(124, 58, 237, 0.1);
}

.executions__detail {
  padding: 16px 24px;
  overflow: auto;
}

.executions__json {
  margin: 0;
  padding: 16px;
  border-radius: 8px;
  background: var(--n8n-bg-panel);
  border: 1px solid var(--n8n-border);
  color: #f5d76e;
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-word;
}

.executions__badge {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 999px;
  text-transform: lowercase;
}

.executions__badge--success {
  background: var(--n8n-success-dim);
  color: var(--n8n-success);
}

.executions__badge--error {
  background: rgba(248, 113, 113, 0.15);
  color: var(--n8n-danger);
}

.executions__time {
  font-size: 11px;
  color: var(--n8n-text-dim);
}
</style>
