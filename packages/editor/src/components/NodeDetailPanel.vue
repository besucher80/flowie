<script setup lang="ts">
import { computed } from 'vue';
import { useWorkflowStore } from '../stores/workflow';
import { useCredentialsStore } from '../stores/credentials';
import { usePermissions } from '../composables/usePermissions';
import type { CredentialType } from '../types';

const props = defineProps<{
  overlay?: boolean;
}>();

defineEmits<{ close: [] }>();

const store = useWorkflowStore();
const credentialsStore = useCredentialsStore();
const { canEdit, isViewer } = usePermissions();

const selectedNode = computed(() => store.getSelectedNode());
const selectedNodeType = computed(() => store.getSelectedNodeType());

const webhookUrl = computed(() => {
  if (selectedNode.value?.data.nodeType !== 'webhookTrigger') return null;
  const path = String(getParameterValue('path') ?? 'my-webhook').trim();
  return `${window.location.origin}/api/webhook/${path}`;
});

function getParameterValue(name: string): unknown {
  const params = selectedNode.value?.data.parameters as Record<string, unknown> | undefined;
  return params?.[name];
}

function onParameterChange(name: string, event: Event) {
  if (!canEdit.value) return;
  const target = event.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
  let value: unknown = target.value;

  if (target.type === 'number') {
    value = target.value === '' ? undefined : Number(target.value);
  } else if (target.type === 'checkbox') {
    value = (target as HTMLInputElement).checked;
  } else if (target.tagName === 'SELECT' && (target as HTMLSelectElement).options[0]?.value === 'true') {
    value = target.value === 'true';
  } else if (target.tagName === 'SELECT' && target.value === '') {
    value = '';
  }

  store.updateSelectedNodeParameter(name, value);
}

function credentialOptions(property: { credentialTypes?: CredentialType[] }) {
  return credentialsStore.credentialsForTypes(property.credentialTypes);
}

function getSettingValue(name: string): unknown {
  const settings = selectedNode.value?.data.settings as Record<string, unknown> | undefined;
  return settings?.[name];
}

function onSettingChange(name: string, event: Event) {
  if (!canEdit.value) return;
  const target = event.target as HTMLInputElement | HTMLSelectElement;
  let value: unknown = target.value;

  if (target.type === 'number') {
    value = target.value === '' ? undefined : Number(target.value);
  } else if (target.type === 'checkbox') {
    value = (target as HTMLInputElement).checked;
  }

  store.updateSelectedNodeSetting(name, value);
}
</script>

<template>
  <aside class="panel" :class="{ 'panel--overlay': props.overlay }">
    <div v-if="props.overlay" class="panel__top">
      <h2 class="panel__title">Node Settings</h2>
      <button type="button" class="panel__close" aria-label="Close" @click="$emit('close')">
        ×
      </button>
    </div>

    <template v-if="selectedNode && selectedNodeType">
      <h2 v-if="!props.overlay" class="panel__title">Node Settings</h2>
      <p class="panel__subtitle">{{ selectedNodeType.displayName }}</p>
      <p class="panel__description">{{ selectedNodeType.description }}</p>

      <p v-if="isViewer" class="panel__readonly-hint">Read-only — viewer accounts cannot edit nodes.</p>

      <div class="panel__expressions-hint" v-pre>
        Expressions: {{ $json.field }}, {{ $binary.data.fileName }}, {{ $itemIndex }}
      </div>

      <div v-if="webhookUrl" class="panel__webhook">
        <span class="panel__label">Webhook URL</span>
        <code class="panel__webhook-url">{{ webhookUrl }}</code>
        <p class="panel__hint">Save workflow after changing path. Test with curl:</p>
        <code class="panel__webhook-curl">curl -X POST {{ webhookUrl }} -H "Content-Type: application/json" -d '{"hello":"world"}'</code>
      </div>

      <div v-if="selectedNodeType.properties.length === 0" class="panel__empty">
        This node has no configurable parameters.
      </div>

      <form v-else class="panel__form" @submit.prevent>
        <label
          v-for="property in selectedNodeType.properties"
          :key="property.name"
          class="panel__field"
        >
          <span class="panel__label">
            {{ property.displayName }}
            <span v-if="property.description" class="panel__hint">{{ property.description }}</span>
          </span>

          <textarea
            v-if="property.type === 'json'"
            class="panel__input panel__input--textarea"
            :value="String(getParameterValue(property.name) ?? property.default ?? '')"
            rows="4"
            :disabled="!canEdit"
            @change="onParameterChange(property.name, $event)"
          />

          <select
            v-else-if="property.type === 'credential'"
            class="panel__input"
            :value="String(getParameterValue(property.name) ?? property.default ?? '')"
            :disabled="!canEdit"
            @change="onParameterChange(property.name, $event)"
          >
            <option value="">— None —</option>
            <option
              v-for="credential in credentialOptions(property)"
              :key="credential.id"
              :value="credential.id"
            >
              {{ credential.name }} ({{ credentialsStore.credentialTypeLabels[credential.type] }})
            </option>
          </select>

          <select
            v-else-if="property.type === 'boolean'"
            class="panel__input"
            :value="String(getParameterValue(property.name) ?? property.default ?? false)"
            :disabled="!canEdit"
            @change="onParameterChange(property.name, $event)"
          >
            <option value="true">true</option>
            <option value="false">false</option>
          </select>

          <input
            v-else-if="property.type === 'number'"
            class="panel__input"
            type="number"
            :value="Number(getParameterValue(property.name) ?? property.default ?? 0)"
            :disabled="!canEdit"
            @change="onParameterChange(property.name, $event)"
          />

          <input
            v-else
            class="panel__input"
            type="text"
            :value="String(getParameterValue(property.name) ?? property.default ?? '')"
            :disabled="!canEdit"
            @change="onParameterChange(property.name, $event)"
          />
        </label>
      </form>

      <section class="panel__error-settings">
        <h3 class="panel__section-title">Error Handling</h3>

        <label class="panel__field panel__field--checkbox">
          <input
            type="checkbox"
            :checked="Boolean(getSettingValue('retryOnFail'))"
            :disabled="!canEdit"
            @change="onSettingChange('retryOnFail', $event)"
          />
          <span>Retry on fail</span>
        </label>

        <template v-if="getSettingValue('retryOnFail')">
          <label class="panel__field">
            <span class="panel__label">Max retries</span>
            <input
              class="panel__input"
              type="number"
              min="0"
              max="10"
              :value="Number(getSettingValue('maxRetries') ?? 3)"
              :disabled="!canEdit"
              @change="onSettingChange('maxRetries', $event)"
            />
          </label>

          <label class="panel__field">
            <span class="panel__label">Wait between retries (ms)</span>
            <input
              class="panel__input"
              type="number"
              min="0"
              max="60000"
              step="100"
              :value="Number(getSettingValue('waitBetweenRetriesMs') ?? 1000)"
              :disabled="!canEdit"
              @change="onSettingChange('waitBetweenRetriesMs', $event)"
            />
          </label>
        </template>

        <label class="panel__field panel__field--checkbox">
          <input
            type="checkbox"
            :checked="Boolean(getSettingValue('continueOnFail'))"
            :disabled="!canEdit"
            @change="onSettingChange('continueOnFail', $event)"
          />
          <span>Continue on fail (use error output)</span>
        </label>
      </section>
    </template>

    <template v-else>
      <h2 v-if="!props.overlay" class="panel__title">Node Settings</h2>
      <p class="panel__empty">Click a node on the canvas to {{ canEdit ? 'edit' : 'view' }} its parameters.</p>
    </template>
  </aside>
</template>

<style scoped>
.panel {
  width: 300px;
  padding: 16px;
  background: var(--n8n-bg-panel);
  border-left: 1px solid var(--n8n-border);
  overflow-y: auto;
}

.panel--overlay {
  width: 100%;
  border-left: none;
}

.panel__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.panel__close {
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--n8n-text-muted);
  font-size: 18px;
}

.panel__close:hover {
  background: var(--n8n-bg-elevated);
  color: var(--n8n-text);
}

.panel__title {
  margin: 0 0 4px;
  font-size: 14px;
  font-weight: 600;
}

.panel__top .panel__title {
  margin: 0;
}

.panel__subtitle {
  margin: 0 0 8px;
  font-size: 13px;
  color: var(--n8n-success);
}

.panel__description {
  margin: 0 0 16px;
  font-size: 12px;
  color: var(--n8n-text-dim);
  line-height: 1.4;
}

.panel__readonly-hint {
  margin: 0 0 12px;
  padding: 8px 10px;
  background: var(--n8n-warning-bg);
  border-radius: 6px;
  font-size: 11px;
  color: var(--n8n-warning);
  line-height: 1.4;
}

.panel__input:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.panel__expressions-hint {
  margin: -8px 0 16px;
  padding: 8px 10px;
  background: var(--n8n-bg-elevated);
  border-radius: 6px;
  font-size: 11px;
  color: var(--n8n-text-muted);
  line-height: 1.5;
}

.panel__empty {
  font-size: 13px;
  color: var(--n8n-text-dim);
  line-height: 1.4;
}

.panel__form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.panel__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.panel__label {
  font-size: 12px;
  font-weight: 500;
  color: var(--n8n-text);
}

.panel__hint {
  display: block;
  font-weight: 400;
  color: var(--n8n-text-dim);
  margin-top: 2px;
}

.panel__input {
  padding: 8px 10px;
  border-radius: 6px;
  border: 1px solid var(--n8n-border);
  background: var(--n8n-bg-input);
  color: var(--n8n-text);
  font-size: 13px;
}

.panel__input--textarea {
  resize: vertical;
  font-family: ui-monospace, monospace;
  font-size: 12px;
}

.panel__webhook {
  margin-bottom: 16px;
  padding: 10px;
  background: var(--n8n-bg-elevated);
  border-radius: 6px;
  border: 1px solid var(--n8n-border);
}

.panel__webhook-url,
.panel__webhook-curl {
  display: block;
  margin-top: 6px;
  padding: 8px;
  background: var(--n8n-bg);
  border-radius: 4px;
  font-size: 11px;
  word-break: break-all;
  color: var(--n8n-success);
}

.panel__error-settings {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--n8n-border);
}

.panel__section-title {
  margin: 0 0 12px;
  font-size: 12px;
  font-weight: 600;
  color: var(--n8n-text);
}

.panel__field--checkbox {
  flex-direction: row;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--n8n-text);
}

.panel__field--checkbox input {
  accent-color: var(--n8n-success);
}
</style>
