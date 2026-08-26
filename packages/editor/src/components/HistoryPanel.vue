<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { storeToRefs } from 'pinia';
import { api } from '../api/client';
import { usePermissions } from '../composables/usePermissions';
import { useWorkflowStore } from '../stores/workflow';
import type { WorkflowSnapshotDto } from '../types';

const emit = defineEmits<{ close: [] }>();

const store = useWorkflowStore();
const { currentWorkflow } = storeToRefs(store);
const { canEdit } = usePermissions();

const snapshots = ref<WorkflowSnapshotDto[]>([]);
const loading = ref(false);
const restoring = ref(false);
const error = ref<string | null>(null);

onMounted(() => {
  void loadSnapshots();
});

async function loadSnapshots() {
  if (!currentWorkflow.value) return;
  loading.value = true;
  error.value = null;
  try {
    snapshots.value = await api.getWorkflowSnapshots(currentWorkflow.value.id);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    loading.value = false;
  }
}

async function handleRestore(snapshot: WorkflowSnapshotDto) {
  if (!currentWorkflow.value || !canEdit.value) return;
  if (!confirm(`Restore snapshot from ${new Date(snapshot.createdAt).toLocaleString()}?`)) {
    return;
  }

  restoring.value = true;
  error.value = null;
  try {
    await api.restoreWorkflowSnapshot(currentWorkflow.value.id, snapshot.id);
    await store.selectWorkflow(currentWorkflow.value.id);
    await loadSnapshots();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    restoring.value = false;
  }
}

function formatDate(value: string) {
  return new Date(value).toLocaleString();
}
</script>

<template>
  <Teleport to="body">
    <div class="overlay" @click.self="emit('close')">
      <div class="modal" role="dialog" aria-modal="true">
        <header class="modal__header">
          <h2 class="modal__title">Workflow History</h2>
          <button class="modal__close" type="button" @click="emit('close')">×</button>
        </header>

        <p class="modal__hint">
          Snapshots are created automatically on each save. Latest {{ snapshots.length }} versions kept.
        </p>

        <div v-if="error" class="modal__error">{{ error }}</div>
        <div v-if="loading" class="modal__empty">Loading history…</div>
        <p v-else-if="snapshots.length === 0" class="modal__empty">No snapshots yet — save the workflow once.</p>

        <ul v-else class="modal__list">
          <li v-for="snapshot in snapshots" :key="snapshot.id" class="modal__item">
            <div>
              <strong>{{ formatDate(snapshot.createdAt) }}</strong>
              <span class="modal__meta">
                {{ snapshot.nodes.length }} nodes · {{ snapshot.name }}
              </span>
            </div>
            <button
              v-if="canEdit"
              class="modal__btn"
              type="button"
              :disabled="restoring"
              @click="handleRestore(snapshot)"
            >
              Restore
            </button>
          </li>
        </ul>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.55);
}

.modal {
  width: min(480px, 92vw);
  max-height: 85vh;
  overflow-y: auto;
  padding: 20px;
  background: var(--n8n-bg-panel);
  border: 1px solid var(--n8n-border-strong);
  border-radius: 10px;
}

.modal__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.modal__title {
  margin: 0;
  font-size: 18px;
}

.modal__close {
  border: none;
  background: transparent;
  color: #a1a1aa;
  font-size: 24px;
}

.modal__hint,
.modal__empty {
  margin: 0 0 16px;
  font-size: 12px;
  color: #71717a;
  line-height: 1.4;
}

.modal__error {
  margin-bottom: 12px;
  font-size: 12px;
  color: #f87171;
}

.modal__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.modal__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  background: var(--n8n-bg-elevated);
  border: 1px solid var(--n8n-border);
  border-radius: 6px;
}

.modal__meta {
  display: block;
  margin-top: 2px;
  font-size: 11px;
  color: #71717a;
}

.modal__btn {
  padding: 6px 10px;
  border: none;
  border-radius: 6px;
  background: var(--n8n-bg-elevated);
  color: var(--n8n-text);
  font-size: 12px;
}

.modal__btn:disabled {
  opacity: 0.5;
}
</style>
