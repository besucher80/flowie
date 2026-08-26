<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { api } from '../api/client';
import { useProjectsStore } from '../stores/projects';
import { useWorkflowStore } from '../stores/workflow';
import type { WorkflowTemplateMeta } from '../types';

const emit = defineEmits<{ close: [] }>();

const workflowStore = useWorkflowStore();
const projectsStore = useProjectsStore();
const { selectedProjectId } = storeToRefs(projectsStore);

const templates = ref<WorkflowTemplateMeta[]>([]);
const loading = ref(false);
const creatingId = ref<string | null>(null);
const error = ref<string | null>(null);
const search = ref('');
const activeCategory = ref<string>('all');

const CATEGORY_LABELS: Record<string, string> = {
  'getting-started': 'Getting Started',
  notify: 'Notify & Integrate',
  ops: 'Ops & Data',
  ai: 'AI Light',
  sales: 'Sales',
  'it-ops': 'IT Ops',
  marketing: 'Marketing',
  'document-ops': 'Document Ops',
  support: 'Support',
  other: 'Other',
  general: 'General',
};

function categoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? category.replace(/-/g, ' ');
}

const categories = computed(() => {
  const counts = new Map<string, number>();
  for (const template of templates.value) {
    counts.set(template.category, (counts.get(template.category) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort(([a], [b]) => categoryLabel(a).localeCompare(categoryLabel(b)))
    .map(([id, count]) => ({ id, label: categoryLabel(id), count }));
});

const filteredTemplates = computed(() => {
  const q = search.value.trim().toLowerCase();
  return templates.value.filter((template) => {
    if (activeCategory.value !== 'all' && template.category !== activeCategory.value) {
      return false;
    }
    if (!q) return true;
    return (
      template.name.toLowerCase().includes(q) ||
      template.description.toLowerCase().includes(q) ||
      template.id.toLowerCase().includes(q) ||
      template.credentials.some((c) => c.toLowerCase().includes(q))
    );
  });
});

watch(categories, (cats) => {
  if (activeCategory.value !== 'all' && !cats.some((c) => c.id === activeCategory.value)) {
    activeCategory.value = 'all';
  }
});

onMounted(async () => {
  loading.value = true;
  error.value = null;
  try {
    templates.value = await api.getTemplates();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    loading.value = false;
  }
});

async function useTemplate(template: WorkflowTemplateMeta) {
  creatingId.value = template.id;
  error.value = null;
  try {
    const workflow = await api.createWorkflowFromTemplate(template.id, {
      projectId: selectedProjectId.value,
    });
    await workflowStore.loadWorkflows(selectedProjectId.value);
    await workflowStore.selectWorkflow(workflow.id);
    emit('close');
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    creatingId.value = null;
  }
}
</script>

<template>
  <Teleport to="body">
    <div class="overlay" @click.self="emit('close')">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="templates-title">
        <header class="modal__header">
          <h2 id="templates-title" class="modal__title">Templates</h2>
          <button type="button" class="modal__close" aria-label="Close" @click="emit('close')">
            ×
          </button>
        </header>

        <p class="modal__hint">
          Create a workflow from a curated starter. Credentials are never baked into templates.
        </p>

        <div class="modal__toolbar">
          <input
            v-model="search"
            class="modal__search"
            type="search"
            placeholder="Search templates…"
            aria-label="Search templates"
          />
          <span class="modal__count">{{ filteredTemplates.length }} / {{ templates.length }}</span>
        </div>

        <div class="modal__tabs" role="tablist" aria-label="Template categories">
          <button
            type="button"
            role="tab"
            class="modal__tab"
            :class="{ 'modal__tab--active': activeCategory === 'all' }"
            :aria-selected="activeCategory === 'all'"
            @click="activeCategory = 'all'"
          >
            All
            <span class="modal__tab-count">{{ templates.length }}</span>
          </button>
          <button
            v-for="cat in categories"
            :key="cat.id"
            type="button"
            role="tab"
            class="modal__tab"
            :class="{ 'modal__tab--active': activeCategory === cat.id }"
            :aria-selected="activeCategory === cat.id"
            @click="activeCategory = cat.id"
          >
            {{ cat.label }}
            <span class="modal__tab-count">{{ cat.count }}</span>
          </button>
        </div>

        <p v-if="error" class="modal__error">{{ error }}</p>
        <p v-if="loading" class="modal__empty">Loading templates…</p>
        <p v-else-if="!loading && templates.length === 0" class="modal__empty">
          No templates found. Ensure the <code>templates/</code> folder exists at the repo root.
        </p>
        <p v-else-if="filteredTemplates.length === 0" class="modal__empty">
          No templates match this filter.
        </p>

        <ul v-else class="modal__list">
          <li v-for="template in filteredTemplates" :key="template.id" class="modal__item">
            <div class="modal__item-body">
              <div class="modal__item-title">
                <strong>{{ template.name }}</strong>
                <span class="modal__meta">{{ categoryLabel(template.category) }}</span>
              </div>
              <p class="modal__desc">{{ template.description }}</p>
              <p v-if="template.credentials.length" class="modal__creds">
                Credentials: {{ template.credentials.join(', ') }}
              </p>
            </div>
            <button
              type="button"
              class="modal__btn"
              :disabled="creatingId === template.id"
              @click="useTemplate(template)"
            >
              {{ creatingId === template.id ? 'Creating…' : 'Use' }}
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
  width: min(640px, 94vw);
  max-height: 85vh;
  display: flex;
  flex-direction: column;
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
  flex-shrink: 0;
}

.modal__title {
  margin: 0;
  font-size: 18px;
}

.modal__close {
  border: none;
  background: transparent;
  color: var(--n8n-text-muted);
  font-size: 24px;
}

.modal__hint,
.modal__empty {
  margin: 0 0 12px;
  font-size: 12px;
  color: var(--n8n-text-muted);
  line-height: 1.4;
  flex-shrink: 0;
}

.modal__toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
  flex-shrink: 0;
}

.modal__search {
  flex: 1;
  padding: 8px 12px;
  border-radius: 8px;
  border: 1px solid var(--n8n-border);
  background: var(--n8n-bg-input);
  color: var(--n8n-text);
  font-size: 13px;
}

.modal__count {
  font-size: 11px;
  color: var(--n8n-text-dim);
  white-space: nowrap;
}

.modal__tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 14px;
  flex-shrink: 0;
}

.modal__tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border: 1px solid var(--n8n-border);
  border-radius: 8px;
  background: transparent;
  color: var(--n8n-text-muted);
  font-size: 12px;
}

.modal__tab:hover {
  border-color: var(--n8n-border-strong);
  color: var(--n8n-text);
}

.modal__tab--active {
  border-color: var(--n8n-cta);
  background: rgba(255, 109, 90, 0.12);
  color: var(--n8n-text);
}

.modal__tab-count {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--n8n-bg);
  color: var(--n8n-text-dim);
}

.modal__error {
  margin: 0 0 12px;
  font-size: 12px;
  color: var(--n8n-danger);
  flex-shrink: 0;
}

.modal__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow-y: auto;
  min-height: 0;
}

.modal__item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 12px;
  background: var(--n8n-bg-elevated);
  border: 1px solid var(--n8n-border);
  border-radius: 8px;
}

.modal__item-body {
  min-width: 0;
}

.modal__item-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.modal__meta {
  font-size: 10px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--n8n-bg);
  color: var(--n8n-text-dim);
}

.modal__desc {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--n8n-text-muted);
  line-height: 1.4;
}

.modal__creds {
  margin: 6px 0 0;
  font-size: 11px;
  color: var(--n8n-warning);
}

.modal__btn {
  flex-shrink: 0;
  padding: 8px 12px;
  border: none;
  border-radius: 6px;
  background: var(--n8n-cta);
  color: white;
  font-size: 12px;
  font-weight: 600;
}

.modal__btn:disabled {
  opacity: 0.55;
}
</style>
