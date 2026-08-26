<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { useAuthStore } from '../stores/auth';
import { useProjectsStore } from '../stores/projects';
import { useUiStore } from '../stores/ui';
import { useWorkflowStore } from '../stores/workflow';
import { usePermissions } from '../composables/usePermissions';
import HistoryPanel from './HistoryPanel.vue';
import TemplatesPanel from './TemplatesPanel.vue';

const authStore = useAuthStore();
const projectsStore = useProjectsStore();
const uiStore = useUiStore();
const store = useWorkflowStore();
const { canEdit, canCreateWorkflow, isViewer } = usePermissions();
const { user } = storeToRefs(authStore);
const { selectedProject } = storeToRefs(projectsStore);
const { workflows, currentWorkflow, saving, error, lastExecution } = storeToRefs(store);
const { activeTab, workflowActive } = storeToRefs(uiStore);

const showHistory = ref(false);
const showTemplates = ref(false);
const menuOpen = ref(false);
const editingName = ref(false);
const nameDraft = ref('');
const shareCopied = ref(false);

const errorWorkflowOptions = computed(() =>
  workflows.value.filter((wf) => wf.id !== currentWorkflow.value?.id),
);

const errorWorkflowId = computed({
  get: () => currentWorkflow.value?.settings?.errorWorkflowId ?? '',
  set: (value: string) => {
    store.updateErrorWorkflowId(value || null);
  },
});

watch(
  () => currentWorkflow.value?.id,
  (id) => {
    uiStore.loadActiveForWorkflow(id ?? null);
    nameDraft.value = currentWorkflow.value?.name ?? '';
    menuOpen.value = false;
  },
  { immediate: true },
);

async function handleSelect(event: Event) {
  const id = (event.target as HTMLSelectElement).value;
  menuOpen.value = false;
  if (id) await store.selectWorkflow(id);
}

async function commitName() {
  editingName.value = false;
  if (!currentWorkflow.value || !canEdit.value) return;
  const next = nameDraft.value.trim();
  if (!next || next === currentWorkflow.value.name) {
    nameDraft.value = currentWorkflow.value.name;
    return;
  }
  currentWorkflow.value = { ...currentWorkflow.value, name: next };
  await store.saveWorkflow();
}

function onActiveToggle(event: Event) {
  const checked = (event.target as HTMLInputElement).checked;
  uiStore.setWorkflowActive(currentWorkflow.value?.id ?? null, checked);
}

async function handleCreate() {
  menuOpen.value = false;
  await store.createWorkflow('Untitled Workflow', projectsStore.selectedProjectId);
}

async function handleDelete() {
  if (!currentWorkflow.value || !canEdit.value) return;
  if (!confirm(`Delete workflow "${currentWorkflow.value.name}"? This cannot be undone.`)) {
    return;
  }
  menuOpen.value = false;
  await store.deleteWorkflow(currentWorkflow.value.id);
}

async function handleShare() {
  try {
    await navigator.clipboard.writeText(window.location.href);
    shareCopied.value = true;
    window.setTimeout(() => {
      shareCopied.value = false;
    }, 1600);
  } catch {
    /* ignore */
  }
}

function openTemplates() {
  menuOpen.value = false;
  showTemplates.value = true;
}

async function onErrorWorkflowChange() {
  await store.saveWorkflow();
}
</script>

<template>
  <header class="toolbar">
    <div class="toolbar__left">
      <template v-if="currentWorkflow">
        <input
          v-if="editingName && canEdit"
          v-model="nameDraft"
          class="toolbar__name-input"
          @keyup.enter="commitName"
          @blur="commitName"
        />
        <button
          v-else
          type="button"
          class="toolbar__name"
          :disabled="!canEdit"
          @click="editingName = true"
        >
          {{ currentWorkflow.name }}
        </button>
      </template>
      <span v-else class="toolbar__name toolbar__name--muted">No workflow</span>

      <span v-if="isViewer" class="toolbar__tag toolbar__tag--warn">Read-only</span>
      <span v-else-if="selectedProject" class="toolbar__tag">{{ selectedProject.name }}</span>
    </div>

    <nav class="toolbar__tabs" aria-label="Views">
      <button
        type="button"
        class="toolbar__tab"
        :class="{ 'toolbar__tab--active': activeTab === 'editor' }"
        @click="uiStore.setTab('editor')"
      >
        Editor
      </button>
      <button
        type="button"
        class="toolbar__tab"
        :class="{ 'toolbar__tab--active': activeTab === 'executions' }"
        @click="uiStore.setTab('executions')"
      >
        Executions
      </button>
      <button
        type="button"
        class="toolbar__tab"
        :class="{ 'toolbar__tab--active': activeTab === 'tests' }"
        @click="uiStore.setTab('tests')"
      >
        Tests
      </button>
    </nav>

    <div class="toolbar__right">
      <label v-if="currentWorkflow" class="toolbar__active" title="Activate workflow">
        <span>Active</span>
        <input
          type="checkbox"
          class="toolbar__switch"
          :checked="workflowActive"
          @change="onActiveToggle"
        />
      </label>

      <button type="button" class="toolbar__share" @click="handleShare">
        {{ shareCopied ? 'Copied' : 'Share' }}
      </button>

      <span class="toolbar__saved">{{ saving ? 'Saving…' : 'Saved' }}</span>

      <button
        type="button"
        class="toolbar__icon-btn"
        title="Version history"
        :disabled="!currentWorkflow"
        @click="showHistory = true"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8">
          <circle cx="12" cy="12" r="8" />
          <path d="M12 8v4l3 2" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>

      <div class="toolbar__menu-wrap">
        <button
          type="button"
          class="toolbar__icon-btn"
          title="Workflow settings"
          aria-haspopup="menu"
          :aria-expanded="menuOpen"
          @click="menuOpen = !menuOpen"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
            <circle cx="6" cy="12" r="1.6" />
            <circle cx="12" cy="12" r="1.6" />
            <circle cx="18" cy="12" r="1.6" />
          </svg>
        </button>

        <div v-if="menuOpen" class="toolbar__menu-backdrop" @click="menuOpen = false" />

        <div v-if="menuOpen" class="toolbar__menu" role="menu">
          <label class="toolbar__menu-field">
            <span>Workflow</span>
            <select :value="currentWorkflow?.id ?? ''" @change="handleSelect">
              <option value="" disabled>Select workflow</option>
              <option v-for="wf in workflows" :key="wf.id" :value="wf.id">
                {{ wf.name }}
              </option>
            </select>
          </label>

          <button
            v-if="canCreateWorkflow"
            type="button"
            class="toolbar__menu-item"
            @click="handleCreate"
          >
            New workflow
          </button>
          <button
            v-if="canCreateWorkflow"
            type="button"
            class="toolbar__menu-item"
            @click="openTemplates"
          >
            Templates
          </button>
          <button
            v-if="canEdit"
            type="button"
            class="toolbar__menu-item"
            :disabled="!currentWorkflow || saving"
            @click="store.saveWorkflow(); menuOpen = false"
          >
            Save
          </button>
          <label class="toolbar__menu-item" title="Mock all outbound HTTP">
            <input
              type="checkbox"
              :checked="uiStore.dryRunMode"
              @change="uiStore.setDryRunMode(($event.target as HTMLInputElement).checked)"
            />
            Dry-run executions
          </label>

          <label v-if="currentWorkflow && canEdit" class="toolbar__menu-field">
            <span>Error workflow</span>
            <select v-model="errorWorkflowId" @change="onErrorWorkflowChange">
              <option value="">None</option>
              <option v-for="wf in errorWorkflowOptions" :key="wf.id" :value="wf.id">
                {{ wf.name }}
              </option>
            </select>
          </label>

          <div v-if="user" class="toolbar__menu-user">
            {{ user.displayName }} · {{ user.role }}
          </div>

          <button
            v-if="canEdit && currentWorkflow"
            type="button"
            class="toolbar__menu-item toolbar__menu-item--danger"
            @click="handleDelete"
          >
            Delete workflow
          </button>
        </div>
      </div>
    </div>

    <p v-if="error" class="toolbar__error">{{ error }}</p>
    <p
      v-else-if="lastExecution"
      class="toolbar__status"
      :class="`toolbar__status--${lastExecution.status}`"
    >
      Last run: {{ lastExecution.status }}
    </p>
  </header>

  <HistoryPanel v-if="showHistory && currentWorkflow" @close="showHistory = false" />
  <TemplatesPanel v-if="showTemplates" @close="showTemplates = false" />
</template>

<style scoped>
.toolbar {
  position: relative;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 16px;
  height: var(--n8n-header-height);
  min-height: var(--n8n-header-height);
  padding: 0 16px;
  background: var(--n8n-bg);
  border-bottom: 1px solid var(--n8n-border);
  z-index: 20;
}

.toolbar__left,
.toolbar__right {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.toolbar__right {
  justify-content: flex-end;
}

.toolbar__name {
  border: none;
  background: transparent;
  color: var(--n8n-text);
  font-size: 15px;
  font-weight: 600;
  padding: 4px 2px;
  border-radius: 6px;
  max-width: 280px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.toolbar__name:hover:not(:disabled) {
  background: var(--n8n-bg-elevated);
}

.toolbar__name--muted {
  color: var(--n8n-text-muted);
}

.toolbar__name-input {
  width: 220px;
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid var(--n8n-border-strong);
  background: var(--n8n-bg-input);
  color: var(--n8n-text);
  font-size: 15px;
  font-weight: 600;
}

.toolbar__tag {
  font-size: 12px;
  font-weight: 500;
  padding: 3px 10px;
  border-radius: 4px;
  background: #2c2c2c;
  color: #b5b5b5;
  white-space: nowrap;
}

.toolbar__tag--warn {
  background: var(--n8n-warning-bg);
  color: var(--n8n-warning);
}

.toolbar__tabs {
  display: flex;
  align-items: stretch;
  align-self: stretch;
  gap: 4px;
  height: 100%;
  padding: 0;
  background: transparent;
  border: none;
}

.toolbar__tab {
  border: none;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: #9a9a9a;
  font-size: 13px;
  font-weight: 500;
  padding: 0 14px;
  border-radius: 0;
}

.toolbar__tab--active {
  background: transparent;
  color: var(--n8n-text);
  border-bottom-color: #ffffff;
}

.toolbar__active {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--n8n-text-muted);
}

.toolbar__switch {
  appearance: none;
  width: 36px;
  height: 20px;
  border-radius: 999px;
  background: #3a3a3a;
  position: relative;
  cursor: pointer;
  border: none;
}

.toolbar__switch::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: white;
  transition: transform 0.15s;
}

.toolbar__switch:checked {
  background: var(--n8n-success);
}

.toolbar__switch:checked::after {
  transform: translateX(16px);
}

.toolbar__share {
  border: 1px solid #3a3a3a;
  background: transparent;
  color: var(--n8n-text);
  font-size: 13px;
  font-weight: 500;
  padding: 6px 12px;
  border-radius: 6px;
}

.toolbar__share:hover {
  background: var(--n8n-bg-elevated);
}

.toolbar__saved {
  font-size: 13px;
  color: #8d8d8d;
}

.toolbar__icon-btn {
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: #c5c5c5;
  display: grid;
  place-items: center;
}

.toolbar__icon-btn:hover:not(:disabled) {
  background: var(--n8n-bg-elevated);
  color: var(--n8n-text);
}

.toolbar__icon-btn:disabled {
  opacity: 0.4;
}

.toolbar__menu-wrap {
  position: relative;
}

.toolbar__menu-backdrop {
  position: fixed;
  inset: 0;
  z-index: 29;
}

.toolbar__menu {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 30;
  width: 260px;
  padding: 10px;
  border-radius: 10px;
  border: 1px solid var(--n8n-border);
  background: #1f1f1f;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.toolbar__menu-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px 6px 8px;
  font-size: 11px;
  color: var(--n8n-text-dim);
}

.toolbar__menu-field select {
  padding: 7px 8px;
  border-radius: 6px;
  border: 1px solid var(--n8n-border);
  background: var(--n8n-bg-input);
  color: var(--n8n-text);
  font-size: 12px;
}

.toolbar__menu-item {
  border: none;
  background: transparent;
  color: var(--n8n-text);
  text-align: left;
  padding: 8px 10px;
  border-radius: 6px;
  font-size: 13px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.toolbar__menu-item:hover:not(:disabled) {
  background: var(--n8n-bg-elevated);
}

.toolbar__menu-item:disabled {
  opacity: 0.45;
}

.toolbar__menu-item--danger {
  color: var(--n8n-danger);
}

.toolbar__menu-user {
  padding: 8px 10px 4px;
  font-size: 11px;
  color: var(--n8n-text-dim);
  border-top: 1px solid var(--n8n-border);
  margin-top: 4px;
}

.toolbar__error,
.toolbar__status {
  position: absolute;
  left: 16px;
  bottom: -20px;
  margin: 0;
  font-size: 11px;
  z-index: 5;
}

.toolbar__error {
  color: var(--n8n-danger);
}

.toolbar__status--success {
  color: var(--n8n-success);
}

.toolbar__status--error {
  color: var(--n8n-danger);
}
</style>
