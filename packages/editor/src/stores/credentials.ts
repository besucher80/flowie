import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '../api/client';
import type { CreateCredentialPayload, CredentialDto, CredentialsConfigDto, CredentialType } from '../types';

export const useCredentialsStore = defineStore('credentials', () => {
  const credentials = ref<CredentialDto[]>([]);
  const config = ref<CredentialsConfigDto | null>(null);
  const loading = ref(false);
  const saving = ref(false);
  const error = ref<string | null>(null);

  let inflightLoad: Promise<void> | null = null;
  const panelOpen = ref(false);

  function openPanel() {
    panelOpen.value = true;
  }

  function closePanel() {
    panelOpen.value = false;
  }

  function clearError() {
    error.value = null;
  }

  async function loadCredentials(): Promise<void> {
    if (inflightLoad) {
      return inflightLoad;
    }

    inflightLoad = (async () => {
      loading.value = true;
      error.value = null;
      try {
        credentials.value = await api.getCredentials();
        try {
          config.value = await api.getCredentialsConfig();
        } catch {
          config.value = {
            provider: 'local',
            vaultConfigured: false,
            storage: 'local',
          };
        }
      } catch (e) {
        error.value = e instanceof Error ? e.message : String(e);
      } finally {
        loading.value = false;
        inflightLoad = null;
      }
    })();

    return inflightLoad;
  }

  async function createCredential(payload: CreateCredentialPayload) {
    saving.value = true;
    error.value = null;
    try {
      const created = await api.createCredential(payload);
      credentials.value = [...credentials.value, created];
      return created;
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e);
      throw e;
    } finally {
      saving.value = false;
    }
  }

  async function updateCredential(
    id: string,
    payload: { name?: string; data?: Record<string, unknown> },
  ) {
    saving.value = true;
    error.value = null;
    try {
      const updated = await api.updateCredential(id, payload);
      credentials.value = credentials.value.map((credential) =>
        credential.id === id ? updated : credential,
      );
      return updated;
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e);
      throw e;
    } finally {
      saving.value = false;
    }
  }

  async function deleteCredential(id: string) {
    saving.value = true;
    error.value = null;
    try {
      await api.deleteCredential(id);
      credentials.value = credentials.value.filter((credential) => credential.id !== id);
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e);
      throw e;
    } finally {
      saving.value = false;
    }
  }

  function credentialsForTypes(types?: CredentialType[]) {
    if (!types || types.length === 0) return credentials.value;
    return credentials.value.filter((credential) => types.includes(credential.type));
  }

  const credentialTypeLabels: Record<CredentialType, string> = {
    httpHeaderAuth: 'HTTP Header Auth',
    httpBasicAuth: 'HTTP Basic Auth',
    apiKey: 'API Key',
    smtp: 'SMTP',
    telegramApi: 'Telegram Bot',
    githubApi: 'GitHub Token',
    slackApi: 'Slack Bot Token',
    openWeatherApi: 'OpenWeatherMap',
    postgres: 'Postgres',
    mysql: 'MySQL',
    redis: 'Redis',
  };

  return {
    credentials,
    config,
    loading,
    saving,
    error,
    panelOpen,
    credentialTypeLabels,
    loadCredentials,
    createCredential,
    updateCredential,
    deleteCredential,
    clearError,
    credentialsForTypes,
    openPanel,
    closePanel,
  };
});
