<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { storeToRefs } from 'pinia';
import { useAuthStore } from '../stores/auth';
import { useCredentialsStore } from '../stores/credentials';
import type { CredentialDto, CredentialType } from '../types';

const emit = defineEmits<{ close: [] }>();

function handleClose() {
  emit('close');
}

const authStore = useAuthStore();
const store = useCredentialsStore();
const { credentials, config, loading, saving, error } = storeToRefs(store);
const { credentialTypeLabels } = store;

type FormMode = 'create' | 'edit';

const formMode = ref<FormMode | null>(null);
const editingId = ref<string | null>(null);
const formError = ref<string | null>(null);
const successMessage = ref<string | null>(null);

onMounted(() => {
  void loadPanel();
});

async function loadPanel() {
  store.clearError();
  if (authStore.config?.enabled && !authStore.user) {
    await authStore.refreshUser().catch(() => undefined);
  }
  await store.loadCredentials();
}

const form = reactive({
  name: '',
  type: 'httpHeaderAuth' as CredentialType,
  headerName: 'Authorization',
  headerValue: '',
  user: '',
  password: '',
  apiKey: 'X-API-Key',
  apiValue: '',
  apiLocation: 'header' as 'header' | 'query',
  host: 'localhost',
  port: 587,
  secure: false,
  accessToken: '',
  connectionString: '',
  redisUrl: 'redis://localhost:6379',
  openWeatherKey: '',
  trelloApiKey: '',
  trelloToken: '',
  twilioAccountSid: '',
  twilioAuthToken: '',
  nextcloudBaseUrl: '',
});

const canManage = computed(() => {
  if (!authStore.config?.enabled) return true;
  const role = authStore.user?.role;
  return role === 'admin' || role === 'editor';
});

const isViewer = computed(
  () => authStore.config?.enabled && authStore.user?.role === 'viewer',
);

const storageLabel = computed(() => {
  if (config.value?.storage === 'vault') return 'HashiCorp Vault';
  return 'Local (encrypted)';
});

function resetForm() {
  form.name = '';
  form.type = 'httpHeaderAuth';
  form.headerName = 'Authorization';
  form.headerValue = '';
  form.user = '';
  form.password = '';
  form.apiKey = 'X-API-Key';
  form.apiValue = '';
  form.apiLocation = 'header';
  form.host = 'localhost';
  form.port = 587;
  form.secure = false;
  form.accessToken = '';
  form.connectionString = '';
  form.redisUrl = 'redis://localhost:6379';
  form.openWeatherKey = '';
  form.trelloApiKey = '';
  form.trelloToken = '';
  form.twilioAccountSid = '';
  form.twilioAuthToken = '';
  form.nextcloudBaseUrl = '';
  editingId.value = null;
  formMode.value = null;
  formError.value = null;
}

function openCreate() {
  store.clearError();
  formError.value = null;
  successMessage.value = null;
  resetForm();
  formMode.value = 'create';
}

function openEdit(credential: CredentialDto) {
  store.clearError();
  formError.value = null;
  successMessage.value = null;
  editingId.value = credential.id;
  form.name = credential.name;
  form.type = credential.type;
  form.headerName = 'Authorization';
  form.headerValue = '';
  form.user = '';
  form.password = '';
  form.apiKey = 'X-API-Key';
  form.apiValue = '';
  form.apiLocation = 'header';
  form.host = 'localhost';
  form.port = 587;
  form.secure = false;
  form.accessToken = '';
  form.connectionString = '';
  form.redisUrl = 'redis://localhost:6379';
  form.openWeatherKey = '';
  form.trelloApiKey = '';
  form.trelloToken = '';
  form.twilioAccountSid = '';
  form.twilioAuthToken = '';
  form.nextcloudBaseUrl = '';
  formMode.value = 'edit';
}

function buildData(): Record<string, unknown> {
  switch (form.type) {
    case 'httpHeaderAuth':
      return { name: form.headerName.trim(), value: form.headerValue.trim() };
    case 'httpBasicAuth':
      return { user: form.user.trim(), password: form.password };
    case 'apiKey':
      return {
        key: form.apiKey.trim(),
        value: form.apiValue.trim(),
        location: form.apiLocation,
      };
    case 'smtp':
      return {
        host: form.host.trim(),
        port: Number(form.port),
        user: form.user.trim(),
        password: form.password,
        secure: Boolean(form.secure),
      };
    case 'telegramApi':
    case 'githubApi':
    case 'slackApi':
    case 'googleApi':
    case 'notionApi':
    case 'airtableApi':
    case 'hubspotApi':
    case 'stripeApi':
    case 'sendGridApi':
    case 'jiraApi':
    case 'openaiApi':
    case 'anthropicApi':
    case 'geminiApi':
      return { accessToken: form.accessToken.trim() };
    case 'openWeatherApi':
      return { apiKey: form.openWeatherKey.trim() };
    case 'postgres':
    case 'mysql':
      return { connectionString: form.connectionString.trim() };
    case 'redis':
      return { url: form.redisUrl.trim() };
    case 'trelloApi':
      return { apiKey: form.trelloApiKey.trim(), token: form.trelloToken.trim() };
    case 'twilioApi':
      return {
        accountSid: form.twilioAccountSid.trim(),
        authToken: form.twilioAuthToken.trim(),
      };
    case 'nextcloudApi':
      return {
        baseUrl: form.nextcloudBaseUrl.trim(),
        user: form.user.trim(),
        password: form.password,
      };
  }
}

function validateSecretFields(): boolean {
  switch (form.type) {
    case 'httpHeaderAuth':
      return Boolean(form.headerName.trim() && form.headerValue.trim());
    case 'httpBasicAuth':
      return Boolean(form.user.trim() && form.password);
    case 'apiKey':
      return Boolean(form.apiKey.trim() && form.apiValue.trim());
    case 'smtp':
      return Boolean(form.host.trim() && form.user.trim() && form.password && form.port);
    case 'telegramApi':
    case 'githubApi':
    case 'slackApi':
    case 'googleApi':
    case 'notionApi':
    case 'airtableApi':
    case 'hubspotApi':
    case 'stripeApi':
    case 'sendGridApi':
    case 'jiraApi':
    case 'openaiApi':
    case 'anthropicApi':
    case 'geminiApi':
      return Boolean(form.accessToken.trim());
    case 'openWeatherApi':
      return Boolean(form.openWeatherKey.trim());
    case 'postgres':
    case 'mysql':
      return Boolean(form.connectionString.trim());
    case 'redis':
      return Boolean(form.redisUrl.trim());
    case 'trelloApi':
      return Boolean(form.trelloApiKey.trim() && form.trelloToken.trim());
    case 'twilioApi':
      return Boolean(form.twilioAccountSid.trim() && form.twilioAuthToken.trim());
    case 'nextcloudApi':
      return Boolean(form.nextcloudBaseUrl.trim() && form.user.trim() && form.password);
  }
}

async function handleSubmit() {
  formError.value = null;
  successMessage.value = null;
  store.clearError();

  if (!form.name.trim()) {
    formError.value = 'Name is required.';
    return;
  }

  if (!canManage.value) {
    formError.value = 'You do not have permission to manage credentials.';
    return;
  }

  try {
    if (formMode.value === 'create') {
      if (!validateSecretFields()) {
        formError.value = 'Please fill in all secret fields (header name, header value, etc.).';
        return;
      }
      const created = await store.createCredential({
        name: form.name.trim(),
        type: form.type,
        data: buildData(),
      });
      successMessage.value = `Credential "${created.name}" created.`;
      resetForm();
      return;
    }

    if (formMode.value === 'edit' && editingId.value) {
      const payload: { name?: string; data?: Record<string, unknown> } = {
        name: form.name.trim(),
      };
      if (validateSecretFields()) {
        payload.data = buildData();
      }
      const updated = await store.updateCredential(editingId.value, payload);
      successMessage.value = `Credential "${updated.name}" saved.`;
      resetForm();
    }
  } catch (e) {
    formError.value = e instanceof Error ? e.message : String(e);
  }
}

async function handleDelete(id: string) {
  if (!confirm('Delete this credential?')) return;
  await store.deleteCredential(id);
  if (editingId.value === id) resetForm();
}

function storageBadge(credential: CredentialDto) {
  return credential.vaultPath ? 'Vault' : 'Local';
}
</script>

<template>
  <Teleport to="body">
    <div class="overlay" @click.self="handleClose">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="credentials-title">
      <header class="modal__header">
        <h2 id="credentials-title" class="modal__title">Credentials</h2>
        <button class="modal__close" type="button" @click="handleClose">×</button>
      </header>

      <p class="modal__hint">
        Storage: <strong>{{ storageLabel }}</strong> — workflows only store credential IDs.
      </p>

      <div v-if="error || formError" class="modal__error">
        {{ formError || error }}
      </div>

      <div v-if="successMessage" class="modal__success">{{ successMessage }}</div>

      <p v-if="isViewer" class="modal__viewer-hint">
        Viewer accounts can use credentials in nodes but cannot create or edit them.
      </p>

      <div v-if="loading" class="modal__empty">Loading credentials…</div>

      <div v-else-if="error && credentials.length === 0" class="modal__retry">
        <p class="modal__empty">Could not load credentials.</p>
        <button class="modal__btn modal__btn--secondary" type="button" @click="loadPanel">
          Retry
        </button>
      </div>

      <template v-else>
        <section v-if="canManage && formMode" class="modal__create">
          <form class="modal__form" novalidate @submit.prevent="handleSubmit">
            <h3 class="modal__form-title">
              {{ formMode === 'create' ? 'New credential' : 'Edit credential' }}
            </h3>

            <label class="modal__field">
              <span>Name</span>
              <input v-model="form.name" class="modal__input" placeholder="My API Key" />
            </label>

            <label class="modal__field">
              <span>Type</span>
              <select
                v-model="form.type"
                class="modal__input"
                :disabled="formMode === 'edit'"
              >
                <option value="httpHeaderAuth">HTTP Header Auth</option>
                <option value="httpBasicAuth">HTTP Basic Auth</option>
                <option value="apiKey">API Key</option>
                <option value="smtp">SMTP</option>
                <option value="telegramApi">Telegram Bot</option>
                <option value="githubApi">GitHub Token</option>
                <option value="slackApi">Slack Bot Token</option>
                <option value="openWeatherApi">OpenWeatherMap</option>
                <option value="postgres">Postgres</option>
                <option value="mysql">MySQL</option>
                <option value="redis">Redis</option>
                <option value="googleApi">Google API Token</option>
                <option value="notionApi">Notion Integration</option>
                <option value="airtableApi">Airtable PAT</option>
                <option value="trelloApi">Trello API</option>
                <option value="hubspotApi">HubSpot Private App</option>
                <option value="stripeApi">Stripe Secret Key</option>
                <option value="twilioApi">Twilio</option>
                <option value="sendGridApi">SendGrid API Key</option>
                <option value="jiraApi">Jira API Token</option>
                <option value="nextcloudApi">Nextcloud</option>
                <option value="openaiApi">OpenAI API Key</option>
                <option value="anthropicApi">Anthropic API Key</option>
                <option value="geminiApi">Google Gemini API Key</option>
              </select>
            </label>

            <template v-if="form.type === 'httpHeaderAuth'">
              <label class="modal__field">
                <span>Header name</span>
                <input v-model="form.headerName" class="modal__input" />
              </label>
              <label class="modal__field">
                <span>
                  Header value
                  {{ formMode === 'edit' ? '(leave empty to keep current)' : '' }}
                </span>
                <input v-model="form.headerValue" class="modal__input" type="password" />
              </label>
            </template>

            <template v-else-if="form.type === 'httpBasicAuth'">
              <label class="modal__field">
                <span>Username</span>
                <input v-model="form.user" class="modal__input" />
              </label>
              <label class="modal__field">
                <span>
                  Password
                  {{ formMode === 'edit' ? '(leave empty to keep current)' : '' }}
                </span>
                <input v-model="form.password" class="modal__input" type="password" />
              </label>
            </template>

            <template v-else-if="form.type === 'apiKey'">
              <label class="modal__field">
                <span>Key name</span>
                <input v-model="form.apiKey" class="modal__input" />
              </label>
              <label class="modal__field">
                <span>
                  Key value
                  {{ formMode === 'edit' ? '(leave empty to keep current)' : '' }}
                </span>
                <input v-model="form.apiValue" class="modal__input" type="password" />
              </label>
              <label class="modal__field">
                <span>Location</span>
                <select v-model="form.apiLocation" class="modal__input">
                  <option value="header">Header</option>
                  <option value="query">Query parameter</option>
                </select>
              </label>
            </template>

            <template v-else-if="form.type === 'smtp'">
              <label class="modal__field">
                <span>Host</span>
                <input v-model="form.host" class="modal__input" placeholder="smtp.example.com" />
              </label>
              <label class="modal__field">
                <span>Port</span>
                <input v-model.number="form.port" class="modal__input" type="number" />
              </label>
              <label class="modal__field">
                <span>User</span>
                <input v-model="form.user" class="modal__input" />
              </label>
              <label class="modal__field">
                <span>
                  Password
                  {{ formMode === 'edit' ? '(leave empty to keep current)' : '' }}
                </span>
                <input v-model="form.password" class="modal__input" type="password" />
              </label>
              <label class="modal__field modal__field--row">
                <input v-model="form.secure" type="checkbox" />
                <span>Secure (TLS)</span>
              </label>
            </template>

            <template
              v-else-if="
                form.type === 'telegramApi' ||
                form.type === 'githubApi' ||
                form.type === 'slackApi' ||
                form.type === 'googleApi' ||
                form.type === 'notionApi' ||
                form.type === 'airtableApi' ||
                form.type === 'hubspotApi' ||
                form.type === 'stripeApi' ||
                form.type === 'sendGridApi' ||
                form.type === 'jiraApi' ||
                form.type === 'openaiApi' ||
                form.type === 'anthropicApi' ||
                form.type === 'geminiApi'
              "
            >
              <label class="modal__field">
                <span>
                  Access token / API key
                  {{ formMode === 'edit' ? '(leave empty to keep current)' : '' }}
                </span>
                <input v-model="form.accessToken" class="modal__input" type="password" />
              </label>
            </template>

            <template v-else-if="form.type === 'openWeatherApi'">
              <label class="modal__field">
                <span>
                  API key
                  {{ formMode === 'edit' ? '(leave empty to keep current)' : '' }}
                </span>
                <input v-model="form.openWeatherKey" class="modal__input" type="password" />
              </label>
            </template>

            <template v-else-if="form.type === 'postgres' || form.type === 'mysql'">
              <label class="modal__field">
                <span>
                  Connection string
                  {{ formMode === 'edit' ? '(leave empty to keep current)' : '' }}
                </span>
                <input
                  v-model="form.connectionString"
                  class="modal__input"
                  :placeholder="
                    form.type === 'postgres'
                      ? 'postgresql://user:pass@localhost:5432/db'
                      : 'mysql://user:pass@localhost:3306/db'
                  "
                />
              </label>
            </template>

            <template v-else-if="form.type === 'redis'">
              <label class="modal__field">
                <span>
                  Redis URL
                  {{ formMode === 'edit' ? '(leave empty to keep current)' : '' }}
                </span>
                <input
                  v-model="form.redisUrl"
                  class="modal__input"
                  placeholder="redis://localhost:6379"
                />
              </label>
            </template>

            <template v-else-if="form.type === 'trelloApi'">
              <label class="modal__field">
                <span>API key</span>
                <input v-model="form.trelloApiKey" class="modal__input" type="password" />
              </label>
              <label class="modal__field">
                <span>
                  Token
                  {{ formMode === 'edit' ? '(leave empty to keep current)' : '' }}
                </span>
                <input v-model="form.trelloToken" class="modal__input" type="password" />
              </label>
            </template>

            <template v-else-if="form.type === 'twilioApi'">
              <label class="modal__field">
                <span>Account SID</span>
                <input v-model="form.twilioAccountSid" class="modal__input" />
              </label>
              <label class="modal__field">
                <span>
                  Auth token
                  {{ formMode === 'edit' ? '(leave empty to keep current)' : '' }}
                </span>
                <input v-model="form.twilioAuthToken" class="modal__input" type="password" />
              </label>
            </template>

            <template v-else-if="form.type === 'nextcloudApi'">
              <label class="modal__field">
                <span>Base URL</span>
                <input
                  v-model="form.nextcloudBaseUrl"
                  class="modal__input"
                  placeholder="https://cloud.example.com"
                />
              </label>
              <label class="modal__field">
                <span>Username</span>
                <input v-model="form.user" class="modal__input" />
              </label>
              <label class="modal__field">
                <span>
                  Password / App password
                  {{ formMode === 'edit' ? '(leave empty to keep current)' : '' }}
                </span>
                <input v-model="form.password" class="modal__input" type="password" />
              </label>
            </template>

            <div class="modal__actions">
              <button class="modal__btn modal__btn--secondary" type="button" @click="resetForm">
                Cancel
              </button>
              <button
                class="modal__btn modal__btn--primary"
                type="button"
                :disabled="saving"
                @click="handleSubmit"
              >
                {{ saving ? 'Saving…' : formMode === 'create' ? 'Create' : 'Save' }}
              </button>
            </div>
          </form>
        </section>

        <ul v-if="credentials.length > 0 && !formMode" class="modal__list">
          <li v-for="credential in credentials" :key="credential.id" class="modal__item">
            <div>
              <strong>{{ credential.name }}</strong>
              <span class="modal__type">
                {{ credentialTypeLabels[credential.type] }} · {{ storageBadge(credential) }}
              </span>
            </div>
            <div v-if="canManage" class="modal__item-actions">
              <button
                class="modal__btn modal__btn--secondary modal__btn--small"
                type="button"
                @click="openEdit(credential)"
              >
                Edit
              </button>
              <button
                class="modal__btn modal__btn--danger"
                type="button"
                :disabled="saving"
                @click="handleDelete(credential.id)"
              >
                Delete
              </button>
            </div>
          </li>
        </ul>

        <p v-else-if="!formMode" class="modal__empty">No credentials yet.</p>

        <section v-if="canManage && !formMode" class="modal__create">
          <button class="modal__btn modal__btn--primary" type="button" @click="openCreate">
            + New credential
          </button>
        </section>
      </template>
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
  color: #e4e4e7;
}

.modal__close {
  border: none;
  background: transparent;
  color: #a1a1aa;
  font-size: 24px;
  cursor: pointer;
}

.modal__hint {
  margin: 0 0 16px;
  font-size: 12px;
  color: #71717a;
  line-height: 1.4;
}

.modal__hint strong {
  color: #a1a1aa;
}

.modal__error {
  margin-bottom: 12px;
  font-size: 12px;
  color: #f87171;
}

.modal__success {
  margin-bottom: 12px;
  font-size: 12px;
  color: #4ade80;
}

.modal__viewer-hint {
  margin: 0 0 16px;
  padding: 10px 12px;
  background: #252545;
  border-radius: 6px;
  font-size: 12px;
  color: #a1a1aa;
  line-height: 1.4;
}

.modal__list {
  list-style: none;
  margin: 0 0 16px;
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
  background: #252545;
  border-radius: 6px;
  border: 1px solid #3f3f5a;
}

.modal__item-actions {
  display: flex;
  gap: 6px;
}

.modal__type {
  display: block;
  margin-top: 2px;
  font-size: 11px;
  color: #71717a;
}

.modal__retry {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 16px;
}

.modal__empty {
  margin: 0 0 16px;
  font-size: 13px;
  color: #71717a;
}

.modal__form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.modal__form-title {
  margin: 0;
  font-size: 14px;
  color: #d4d4d8;
}

.modal__field--row {
  flex-direction: row;
  align-items: center;
  gap: 8px;
}

.modal__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: #d4d4d8;
}

.modal__input {
  padding: 8px 10px;
  border-radius: 6px;
  border: 1px solid #3f3f5a;
  background: #252545;
  color: #e4e4e7;
  font-size: 13px;
}

.modal__input:disabled {
  opacity: 0.6;
}

.modal__actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}

.modal__btn {
  padding: 8px 14px;
  border: none;
  border-radius: 6px;
  font-size: 13px;
  cursor: pointer;
}

.modal__btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.modal__btn--primary {
  background: var(--n8n-cta);
  color: white;
}

.modal__btn--secondary {
  background: var(--n8n-bg-elevated);
  color: var(--n8n-text);
}

.modal__btn--small {
  padding: 6px 10px;
  font-size: 12px;
}

.modal__btn--danger {
  background: #7f1d1d;
  color: #fecaca;
  padding: 6px 10px;
  font-size: 12px;
}
</style>
