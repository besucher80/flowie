<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { api } from '../api/client';
import type { WorkflowTestSuiteSummary } from '../types';

const suites = ref<WorkflowTestSuiteSummary[]>([]);
const loading = ref(false);
const runningSlug = ref<string | null>(null);
const error = ref<string | null>(null);
const message = ref<string | null>(null);

async function load() {
  loading.value = true;
  error.value = null;
  try {
    suites.value = await api.listWorkflowTests();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    loading.value = false;
  }
}

async function runSuite(slug: string) {
  runningSlug.value = slug;
  error.value = null;
  message.value = null;
  try {
    const result = await api.runWorkflowTest(slug);
    message.value = result.passed
      ? `${slug}: all ${result.results.length} case(s) passed`
      : `${slug}: ${result.results.filter((r) => !r.passed).length} failed`;
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    runningSlug.value = null;
  }
}

onMounted(() => {
  void load();
});
</script>

<template>
  <section class="tests">
    <header class="tests__header">
      <div>
        <h2 class="tests__title">Workflow tests</h2>
        <p class="tests__subtitle">
          File-based suites under <code>tests/workflows/</code>. Save a case from Executions, then run
          here or via <code>pnpm test:workflow &lt;slug&gt;</code>.
        </p>
      </div>
      <button type="button" class="tests__btn" :disabled="loading" @click="load">Refresh</button>
    </header>

    <p v-if="error" class="tests__error">{{ error }}</p>
    <p v-if="message" class="tests__message">{{ message }}</p>

    <div v-if="loading && suites.length === 0" class="tests__empty">Loading suites…</div>
    <div v-else-if="suites.length === 0" class="tests__empty">
      No suites yet. Run a workflow, open Executions, and click <strong>Save as test case</strong>.
    </div>

    <ul v-else class="tests__list">
      <li v-for="suite in suites" :key="suite.slug" class="tests__card">
        <div class="tests__card-main">
          <h3 class="tests__slug">{{ suite.slug }}</h3>
          <p class="tests__meta">{{ suite.workflowRef }}</p>
          <p class="tests__meta">Cases: {{ suite.caseIds.join(', ') || '—' }}</p>
          <p v-if="suite.result" class="tests__result">
            Last CLI/JUnit:
            <span :class="suite.result.failures === 0 ? 'tests__ok' : 'tests__fail'">
              {{ suite.result.tests - suite.result.failures }}/{{ suite.result.tests }} passed
            </span>
            <span class="tests__dim">({{ suite.result.path }})</span>
          </p>
          <p v-else class="tests__meta">No JUnit result yet</p>
        </div>
        <button
          type="button"
          class="tests__btn tests__btn--primary"
          :disabled="runningSlug === suite.slug"
          @click="runSuite(suite.slug)"
        >
          {{ runningSlug === suite.slug ? 'Running…' : 'Run' }}
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.tests {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: auto;
  background: var(--n8n-canvas);
}

.tests__header {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
  padding: 20px 24px 12px;
  border-bottom: 1px solid var(--n8n-border);
}

.tests__title {
  margin: 0;
  font-size: 18px;
}

.tests__subtitle {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--n8n-text-muted);
  max-width: 56rem;
}

.tests__subtitle code {
  font-size: 12px;
}

.tests__empty,
.tests__error,
.tests__message {
  padding: 16px 24px;
  font-size: 14px;
}

.tests__error {
  color: var(--n8n-danger);
}

.tests__message {
  color: var(--n8n-success);
}

.tests__list {
  list-style: none;
  margin: 0;
  padding: 16px 24px 32px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.tests__card {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: center;
  padding: 14px 16px;
  border: 1px solid var(--n8n-border);
  border-radius: var(--n8n-radius);
  background: var(--n8n-bg-panel);
}

.tests__slug {
  margin: 0;
  font-size: 15px;
}

.tests__meta,
.tests__result {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--n8n-text-muted);
}

.tests__ok {
  color: var(--n8n-success);
}

.tests__fail {
  color: var(--n8n-danger);
}

.tests__dim {
  color: var(--n8n-text-dim);
}

.tests__btn {
  border: 1px solid var(--n8n-border);
  background: var(--n8n-bg);
  color: inherit;
  border-radius: 8px;
  padding: 8px 12px;
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;
}

.tests__btn:disabled {
  opacity: 0.6;
  cursor: default;
}

.tests__btn--primary {
  border-color: #7c3aed;
  background: rgba(124, 58, 237, 0.12);
}
</style>
