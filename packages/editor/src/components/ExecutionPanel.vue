<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { useWorkflowStore } from '../stores/workflow';
import type { NodeExecutionResult } from '../types';

const store = useWorkflowStore();
const { lastExecution } = storeToRefs(store);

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
            fileExtension: value.fileExtension,
            fileSize: value.fileSize,
            storage: value.storage ?? 'inline',
            storageKey: value.storageKey,
            dataPreview:
              value.storage === 's3' && value.storageKey
                ? `[stored in s3: ${value.storageKey}]`
                : value.data.length > 48
                  ? `${value.data.slice(0, 48)}… (${value.data.length} chars base64)`
                  : value.data,
          },
        ]),
      );
    }
    return output;
  });

  return JSON.stringify(summarized, null, 2);
}
</script>

<template>
  <aside class="panel">
    <h2 class="panel__title">Execution</h2>

    <div v-if="!lastExecution" class="panel__empty">
      Run a workflow to see results here.
    </div>

    <div v-else class="panel__execution">
      <div class="panel__meta">
        <span class="panel__badge" :class="`panel__badge--${lastExecution.status}`">
          {{ lastExecution.status }}
        </span>
        <span class="panel__time">{{ lastExecution.finishedAt }}</span>
      </div>

      <p v-if="lastExecution.error" class="panel__error">{{ lastExecution.error }}</p>

      <div v-for="result in lastExecution.results" :key="result.nodeId" class="panel__node">
        <div class="panel__node-header">
          <strong>{{ result.nodeType }}</strong>
          <span :class="`panel__badge panel__badge--${result.status}`">{{ result.status }}</span>
        </div>
        <pre class="panel__output">{{ formatOutput(result) }}</pre>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.panel {
  width: 320px;
  padding: 16px;
  background: #1e1e38;
  border-left: 1px solid #333;
  overflow-y: auto;
}

.panel__title {
  margin: 0 0 16px;
  font-size: 14px;
  font-weight: 600;
}

.panel__empty {
  font-size: 13px;
  color: #71717a;
}

.panel__meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.panel__time {
  font-size: 11px;
  color: #71717a;
}

.panel__badge {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 999px;
  font-weight: 500;
}

.panel__badge--success {
  background: #166534;
  color: #4ade80;
}

.panel__badge--error {
  background: #7f1d1d;
  color: #f87171;
}

.panel__error {
  color: #f87171;
  font-size: 12px;
  margin-bottom: 12px;
}

.panel__node {
  margin-bottom: 16px;
  padding: 10px;
  background: #252545;
  border-radius: 6px;
}

.panel__node-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
  font-size: 12px;
}

.panel__output {
  margin: 0;
  font-size: 10px;
  color: #a1a1aa;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
