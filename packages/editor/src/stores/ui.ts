import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';

export type EditorTab = 'editor' | 'executions' | 'tests';

const ACTIVE_KEY = 'n8n-rebuild:workflow-active';

export const useUiStore = defineStore('ui', () => {
  const activeTab = ref<EditorTab>('editor');
  const drawerOpen = ref(true);
  const paletteOpen = ref(false);
  const projectsOpen = ref(false);
  const workflowActive = ref(false);

  const showEditor = computed(() => activeTab.value === 'editor');
  const showExecutions = computed(() => activeTab.value === 'executions');
  const showTests = computed(() => activeTab.value === 'tests');
  const dryRunMode = ref(false);

  function setTab(tab: EditorTab) {
    activeTab.value = tab;
  }

  function setDryRunMode(value: boolean) {
    dryRunMode.value = value;
  }

  function toggleDrawer() {
    drawerOpen.value = !drawerOpen.value;
  }

  function openPalette() {
    paletteOpen.value = true;
  }

  function closePalette() {
    paletteOpen.value = false;
  }

  function togglePalette() {
    paletteOpen.value = !paletteOpen.value;
  }

  function toggleProjects() {
    projectsOpen.value = !projectsOpen.value;
  }

  function closeProjects() {
    projectsOpen.value = false;
  }

  function loadActiveForWorkflow(workflowId: string | null) {
    if (!workflowId) {
      workflowActive.value = false;
      return;
    }
    try {
      const raw = localStorage.getItem(ACTIVE_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
      workflowActive.value = Boolean(map[workflowId]);
    } catch {
      workflowActive.value = false;
    }
  }

  function setWorkflowActive(workflowId: string | null, active: boolean) {
    workflowActive.value = active;
    if (!workflowId) return;
    try {
      const raw = localStorage.getItem(ACTIVE_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
      map[workflowId] = active;
      localStorage.setItem(ACTIVE_KEY, JSON.stringify(map));
    } catch {
      /* ignore */
    }
  }

  watch(activeTab, (tab) => {
    if (tab !== 'editor') {
      paletteOpen.value = false;
    }
  });

  return {
    activeTab,
    drawerOpen,
    paletteOpen,
    projectsOpen,
    workflowActive,
    showEditor,
    showExecutions,
    showTests,
    dryRunMode,
    setTab,
    setDryRunMode,
    toggleDrawer,
    openPalette,
    closePalette,
    togglePalette,
    toggleProjects,
    closeProjects,
    loadActiveForWorkflow,
    setWorkflowActive,
  };
});
