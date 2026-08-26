<script setup lang="ts">
import { computed, ref } from 'vue';
import { storeToRefs } from 'pinia';
import { usePermissions } from '../composables/usePermissions';
import { useProjectsStore } from '../stores/projects';
import { useWorkflowStore } from '../stores/workflow';

const projectsStore = useProjectsStore();
const workflowStore = useWorkflowStore();
const { canCreateWorkflow } = usePermissions();
const {
  projects,
  selectedProjectId,
  selectedProject,
  loading,
  saving,
  error,
  canManageSelected,
} = storeToRefs(projectsStore);

const newProjectName = ref('');
const renaming = ref(false);
const renameValue = ref('');

const canCreateProject = computed(() => canCreateWorkflow.value);

const projectWorkflows = computed(() =>
  workflowStore.workflows.filter((workflow) =>
    selectedProjectId.value ? workflow.projectId === selectedProjectId.value : true,
  ),
);

async function handleCreateProject() {
  const name = newProjectName.value.trim();
  if (!name) return;
  await projectsStore.createProject(name);
  newProjectName.value = '';
  await workflowStore.loadWorkflows(projectsStore.selectedProjectId);
}

async function handleSelect(id: string) {
  if (id === selectedProjectId.value) return;
  projectsStore.selectProject(id);
  await workflowStore.loadWorkflows(id);
  if (workflowStore.workflows.length > 0) {
    await workflowStore.selectWorkflow(workflowStore.workflows[0].id);
  } else {
    workflowStore.clearCanvas();
  }
}

function startRename() {
  if (!selectedProject.value || !canManageSelected.value) return;
  renameValue.value = selectedProject.value.name;
  renaming.value = true;
}

async function commitRename() {
  if (!selectedProject.value) return;
  const name = renameValue.value.trim();
  renaming.value = false;
  if (!name || name === selectedProject.value.name) return;
  await projectsStore.renameProject(selectedProject.value.id, name);
}

async function handleSelectWorkflow(id: string) {
  await workflowStore.selectWorkflow(id);
}

async function handleCreateWorkflow() {
  await workflowStore.createWorkflow('Untitled Workflow', projectsStore.selectedProjectId);
}

async function handleDelete() {
  if (!selectedProject.value || !canManageSelected.value) return;
  if (!confirm(`Delete project "${selectedProject.value.name}"? Workflows stay but lose this project link.`)) {
    return;
  }
  const deletedId = selectedProject.value.id;
  await projectsStore.removeProject(deletedId);
  await workflowStore.loadWorkflows(projectsStore.selectedProjectId);
  if (workflowStore.workflows.length > 0) {
    await workflowStore.selectWorkflow(workflowStore.workflows[0].id);
  }
}
</script>

<template>
  <aside class="projects">
    <div class="projects__header">
      <h2 class="projects__title">Projects</h2>
      <span v-if="selectedProject" class="projects__role">{{ selectedProject.role }}</span>
    </div>

    <p v-if="error" class="projects__error">{{ error }}</p>
    <p v-else-if="loading" class="projects__hint">Loading…</p>

    <ul class="projects__list">
      <li
        v-for="project in projects"
        :key="project.id"
        class="projects__item"
        :class="{ 'projects__item--active': project.id === selectedProjectId }"
      >
        <button type="button" class="projects__item-btn" @click="handleSelect(project.id)">
          <span class="projects__item-name">{{ project.name }}</span>
          <span class="projects__item-meta">{{ project.role }}</span>
        </button>
      </li>
    </ul>

    <p v-if="!loading && projects.length === 0" class="projects__hint">No projects yet.</p>

    <div v-if="selectedProject" class="projects__detail">
      <template v-if="renaming">
        <input
          v-model="renameValue"
          class="projects__input"
          @keyup.enter="commitRename"
          @blur="commitRename"
        />
      </template>
      <template v-else>
        <div class="projects__detail-row">
          <strong>{{ selectedProject.name }}</strong>
          <div v-if="canManageSelected" class="projects__detail-actions">
            <button type="button" class="projects__link" @click="startRename">Rename</button>
            <button type="button" class="projects__link projects__link--danger" @click="handleDelete">
              Delete
            </button>
          </div>
        </div>
      </template>

      <p class="projects__hint">Workflows</p>
      <ul class="projects__wf-list">
        <li v-for="workflow in projectWorkflows" :key="workflow.id">
          <button
            type="button"
            class="projects__wf-btn"
            :class="{ 'projects__wf-btn--active': workflow.id === workflowStore.currentWorkflow?.id }"
            @click="handleSelectWorkflow(workflow.id)"
          >
            {{ workflow.name }}
          </button>
        </li>
      </ul>
      <button
        v-if="canCreateWorkflow"
        type="button"
        class="projects__link"
        @click="handleCreateWorkflow"
      >
        + New workflow
      </button>
    </div>

    <form v-if="canCreateProject" class="projects__create" @submit.prevent="handleCreateProject">
      <input
        v-model="newProjectName"
        class="projects__input"
        placeholder="New project name"
        :disabled="saving"
      />
      <button class="projects__btn" type="submit" :disabled="saving || !newProjectName.trim()">
        + Project
      </button>
    </form>
  </aside>
</template>

<style scoped>
.projects {
  width: 220px;
  min-width: 220px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  background: var(--n8n-bg-panel);
  border-right: 1px solid var(--n8n-border);
  overflow-y: auto;
}

.projects__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.projects__title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}

.projects__role {
  font-size: 10px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--n8n-bg-elevated);
  color: var(--n8n-text-muted);
  text-transform: uppercase;
}

.projects__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.projects__item-btn {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 10px 12px;
  border: 1px solid var(--n8n-border);
  border-radius: 8px;
  background: var(--n8n-bg-elevated);
  color: inherit;
  text-align: left;
}

.projects__item--active .projects__item-btn {
  border-color: var(--n8n-success);
  background: var(--n8n-success-dim);
}

.projects__item-name {
  font-size: 13px;
  font-weight: 500;
}

.projects__item-meta {
  font-size: 10px;
  color: var(--n8n-text-dim);
  text-transform: capitalize;
}

.projects__detail {
  padding-top: 8px;
  border-top: 1px solid var(--n8n-border);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.projects__detail-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.projects__detail-actions {
  display: flex;
  gap: 10px;
}

.projects__link {
  border: none;
  background: transparent;
  color: var(--n8n-success);
  font-size: 12px;
  padding: 0;
}

.projects__link--danger {
  color: var(--n8n-danger);
}

.projects__create {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.projects__input {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border-radius: 6px;
  border: 1px solid var(--n8n-border);
  background: var(--n8n-bg-input);
  color: var(--n8n-text);
  font-size: 12px;
}

.projects__btn {
  padding: 8px 12px;
  border: none;
  border-radius: 6px;
  background: var(--n8n-bg-elevated);
  color: var(--n8n-text);
  font-size: 12px;
  font-weight: 500;
}

.projects__btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.projects__hint {
  margin: 0;
  font-size: 11px;
  color: var(--n8n-text-dim);
}

.projects__error {
  margin: 0;
  font-size: 12px;
  color: var(--n8n-danger);
}

.projects__wf-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.projects__wf-btn {
  width: 100%;
  text-align: left;
  border: 1px solid transparent;
  background: transparent;
  color: var(--n8n-text-muted);
  font-size: 12px;
  padding: 7px 8px;
  border-radius: 6px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.projects__wf-btn:hover {
  background: var(--n8n-bg-elevated);
  color: var(--n8n-text);
}

.projects__wf-btn--active {
  background: var(--n8n-success-dim);
  color: var(--n8n-text);
  border-color: var(--n8n-success);
}
</style>
