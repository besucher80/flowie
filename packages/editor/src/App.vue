<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { useAuthStore } from './stores/auth';
import { useCredentialsStore } from './stores/credentials';
import { useProjectsStore } from './stores/projects';
import { useUiStore } from './stores/ui';
import { useWorkflowStore } from './stores/workflow';
import AppNav from './components/AppNav.vue';
import BottomDrawer from './components/BottomDrawer.vue';
import CredentialsPanel from './components/CredentialsPanel.vue';
import ExecutionsView from './components/ExecutionsView.vue';
import TestsView from './components/TestsView.vue';
import NodeDetailPanel from './components/NodeDetailPanel.vue';
import NodePalette from './components/NodePalette.vue';
import ProjectSidebar from './components/ProjectSidebar.vue';
import Toolbar from './components/Toolbar.vue';
import WorkflowCanvas from './components/WorkflowCanvas.vue';
import { usePermissions } from './composables/usePermissions';

const authStore = useAuthStore();
const workflowStore = useWorkflowStore();
const credentialsStore = useCredentialsStore();
const projectsStore = useProjectsStore();
const uiStore = useUiStore();
const { canCreateWorkflow, isViewer } = usePermissions();
const { ready, authenticated, config, error: authError } = storeToRefs(authStore);
const { panelOpen } = storeToRefs(credentialsStore);
const { workflows, loading: workflowsLoading, error: workflowError, selectedNodeId } =
  storeToRefs(workflowStore);
const { projectsOpen, paletteOpen, showEditor, showExecutions, showTests } = storeToRefs(uiStore);

const showLogin = computed(
  () => ready.value && config.value?.enabled && !authenticated.value,
);

const showEmptyLibrary = computed(
  () =>
    ready.value &&
    !authError.value &&
    !showLogin.value &&
    !workflowsLoading.value &&
    workflows.value.length === 0,
);

const showNodeDetail = computed(() => showEditor.value && Boolean(selectedNodeId.value));

onMounted(async () => {
  await authStore.init();

  if (!config.value?.enabled || authenticated.value) {
    await bootstrapWorkflows();
  }

  window.addEventListener('keydown', onGlobalKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', onGlobalKeydown);
});

function onGlobalKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && uiStore.paletteOpen) {
    uiStore.closePalette();
  }
}

watch(
  () => workflowStore.currentWorkflow?.id,
  (id) => uiStore.loadActiveForWorkflow(id ?? null),
);

async function bootstrapWorkflows() {
  await projectsStore.loadProjects();
  await workflowStore.loadWorkflows(projectsStore.selectedProjectId);
  void credentialsStore.loadCredentials();

  if (workflowStore.workflows.length === 0 && canCreateWorkflow.value) {
    await workflowStore.createWorkflow('Demo Workflow', projectsStore.selectedProjectId);
  } else if (!workflowStore.currentWorkflow && workflowStore.workflows.length > 0) {
    await workflowStore.selectWorkflow(workflowStore.workflows[0].id);
  }
}

async function handleLogin() {
  await authStore.login();
  if (authStore.authenticated) {
    await bootstrapWorkflows();
  }
}
</script>

<template>
  <div class="app">
    <div v-if="!ready" class="app__gate">Loading…</div>

    <div v-else-if="authError" class="app__gate app__gate--error">
      {{ authError }}
    </div>

    <div v-else-if="showLogin" class="app__gate">
      <h1 class="app__gate-title">n8n-rebuild</h1>
      <p class="app__gate-text">Sign in with Keycloak to continue.</p>
      <button class="app__gate-btn" @click="handleLogin">Sign in</button>
      <p class="app__gate-hint">Test users: admin/admin, editor/editor, viewer/viewer</p>
    </div>

    <template v-else>
      <div class="app__shell">
        <AppNav />

        <div class="app__main">
          <Toolbar />

          <div class="app__workspace">
            <div
              v-if="projectsOpen"
              class="app__flyout-backdrop"
              @click="uiStore.closeProjects()"
            />
            <ProjectSidebar v-if="projectsOpen" class="app__projects-flyout" />

            <div v-if="showEmptyLibrary" class="app__empty">
              <h2 class="app__gate-title">No workflows</h2>
              <p v-if="isViewer" class="app__gate-text">
                Your viewer account has no assigned workflows in this project.
              </p>
              <p v-else class="app__gate-text">Create a workflow using the header to get started.</p>
              <p v-if="workflowError" class="app__gate-error">{{ workflowError }}</p>
            </div>

            <template v-else>
              <div v-if="showEditor" class="app__editor">
                <div class="app__canvas-area">
                  <WorkflowCanvas />

                  <button
                    type="button"
                    class="app__add-nodes"
                    title="Add nodes"
                    @click="uiStore.openPalette()"
                  >
                    +
                  </button>

                  <!-- Visual dim only — never capture pointer/drag events (breaks palette DnD) -->
                  <div v-if="paletteOpen" class="app__palette-backdrop" aria-hidden="true" />
                  <NodePalette
                    v-if="paletteOpen"
                    class="app__palette-overlay"
                    @close="uiStore.closePalette()"
                  />
                  <NodeDetailPanel
                    v-if="showNodeDetail"
                    class="app__detail-overlay"
                    overlay
                    @close="workflowStore.selectNode(null)"
                  />
                </div>

                <BottomDrawer />
              </div>

              <ExecutionsView v-else-if="showExecutions" />
              <TestsView v-else-if="showTests" />
            </template>
          </div>
        </div>
      </div>

      <CredentialsPanel v-if="panelOpen" @close="credentialsStore.closePanel()" />
    </template>
  </div>
</template>

<style scoped>
.app {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--n8n-bg);
  color: var(--n8n-text);
}

.app__shell {
  display: flex;
  flex: 1;
  min-height: 0;
}

.app__main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.app__workspace {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.app__editor {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.app__canvas-area {
  position: relative;
  flex: 1;
  min-height: 0;
}

.app__add-nodes {
  position: absolute;
  top: 16px;
  right: 16px;
  z-index: 12;
  width: 42px;
  height: 42px;
  border: none;
  border-radius: 10px;
  background: #ffffff;
  color: #111111;
  font-size: 22px;
  line-height: 1;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
}

.app__add-nodes:hover {
  background: #f3f3f3;
}

.app__palette-overlay {
  position: absolute !important;
  top: 12px;
  left: 12px;
  bottom: 24px;
  z-index: 26;
  width: 300px !important;
  border-radius: 12px;
  border: 1px solid var(--n8n-border);
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.45);
}

.app__flyout-backdrop {
  position: absolute;
  inset: 0;
  z-index: 24;
  background: rgba(0, 0, 0, 0.35);
}

.app__palette-backdrop {
  position: absolute;
  inset: 0;
  z-index: 24;
  background: rgba(0, 0, 0, 0.35);
  pointer-events: none;
}

.app__projects-flyout {
  position: absolute;
  top: 0;
  left: 0;
  bottom: 0;
  z-index: 25;
  width: 260px !important;
  min-width: 260px !important;
  box-shadow: 8px 0 32px rgba(0, 0, 0, 0.45);
}

.app__detail-overlay {
  position: absolute !important;
  top: 16px;
  right: 16px;
  bottom: 16px;
  z-index: 22;
  width: 340px !important;
  border-radius: var(--n8n-radius-lg);
  border: 1px solid var(--n8n-border);
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.45);
}

.app__empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: var(--n8n-text-muted);
}

.app__gate {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: var(--n8n-text-muted);
}

.app__gate--error {
  color: var(--n8n-danger);
}

.app__gate-title {
  margin: 0;
  font-size: 28px;
  color: var(--n8n-text);
}

.app__gate-text {
  margin: 0;
  color: var(--n8n-text-muted);
}

.app__gate-hint {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--n8n-text-dim);
}

.app__gate-error {
  margin: 8px 0 0;
  font-size: 13px;
  color: var(--n8n-danger);
  max-width: 420px;
  text-align: center;
  line-height: 1.4;
}

.app__gate-btn {
  padding: 10px 18px;
  border: none;
  border-radius: 8px;
  background: var(--n8n-cta);
  color: white;
  font-weight: 600;
  cursor: pointer;
}

.app__gate-btn:hover {
  background: var(--n8n-cta-hover);
}
</style>
