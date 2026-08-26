import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { api } from '../api/client';
import type { ProjectDto, ProjectMemberDto, ProjectRole } from '../types';

const SELECTED_PROJECT_KEY = 'n8n-rebuild.selectedProjectId';

export const useProjectsStore = defineStore('projects', () => {
  const projects = ref<ProjectDto[]>([]);
  const selectedProjectId = ref<string | null>(localStorage.getItem(SELECTED_PROJECT_KEY));
  const members = ref<ProjectMemberDto[]>([]);
  const loading = ref(false);
  const saving = ref(false);
  const error = ref<string | null>(null);

  const selectedProject = computed(
    () => projects.value.find((project) => project.id === selectedProjectId.value) ?? null,
  );

  const canManageSelected = computed(() => {
    const role = selectedProject.value?.role;
    return role === 'owner';
  });

  const canEditInSelected = computed(() => {
    const role = selectedProject.value?.role;
    return role === 'owner' || role === 'editor';
  });

  function clearError() {
    error.value = null;
  }

  function selectProject(id: string | null) {
    selectedProjectId.value = id;
    if (id) {
      localStorage.setItem(SELECTED_PROJECT_KEY, id);
    } else {
      localStorage.removeItem(SELECTED_PROJECT_KEY);
    }
  }

  async function loadProjects() {
    loading.value = true;
    error.value = null;
    try {
      projects.value = await api.getProjects();

      if (projects.value.length === 0) {
        selectProject(null);
        return;
      }

      const stillExists = projects.value.some((project) => project.id === selectedProjectId.value);
      if (!stillExists) {
        selectProject(projects.value[0].id);
      }
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e);
    } finally {
      loading.value = false;
    }
  }

  async function createProject(name: string) {
    saving.value = true;
    error.value = null;
    try {
      const created = await api.createProject({ name });
      projects.value = [...projects.value, created].sort((a, b) => a.name.localeCompare(b.name));
      selectProject(created.id);
      return created;
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e);
      throw e;
    } finally {
      saving.value = false;
    }
  }

  async function renameProject(id: string, name: string) {
    saving.value = true;
    error.value = null;
    try {
      const updated = await api.updateProject(id, { name });
      projects.value = projects.value.map((project) =>
        project.id === id ? { ...project, ...updated, role: project.role } : project,
      );
      return updated;
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e);
      throw e;
    } finally {
      saving.value = false;
    }
  }

  async function removeProject(id: string) {
    saving.value = true;
    error.value = null;
    try {
      await api.deleteProject(id);
      projects.value = projects.value.filter((project) => project.id !== id);
      if (selectedProjectId.value === id) {
        selectProject(projects.value[0]?.id ?? null);
      }
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e);
      throw e;
    } finally {
      saving.value = false;
    }
  }

  async function loadMembers(projectId: string) {
    members.value = await api.getProjectMembers(projectId);
  }

  async function addMember(projectId: string, userId: string, role: ProjectRole) {
    const member = await api.addProjectMember(projectId, { userId, role });
    members.value = [...members.value.filter((item) => item.userId !== userId), member];
    return member;
  }

  async function removeMember(projectId: string, userId: string) {
    await api.removeProjectMember(projectId, userId);
    members.value = members.value.filter((member) => member.userId !== userId);
  }

  return {
    projects,
    selectedProjectId,
    selectedProject,
    members,
    loading,
    saving,
    error,
    canManageSelected,
    canEditInSelected,
    clearError,
    selectProject,
    loadProjects,
    createProject,
    renameProject,
    removeProject,
    loadMembers,
    addMember,
    removeMember,
  };
});
