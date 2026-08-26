import { defineStore } from 'pinia';
import Keycloak from 'keycloak-js';
import { ref } from 'vue';
import type { IAuthConfig, IAuthUser } from '../types/auth';

let keycloakInstance: Keycloak | null = null;

export const useAuthStore = defineStore('auth', () => {
  const config = ref<IAuthConfig | null>(null);
  const user = ref<IAuthUser | null>(null);
  const ready = ref(false);
  const authenticated = ref(false);
  const error = ref<string | null>(null);

  async function loadConfig(): Promise<IAuthConfig> {
    try {
      const response = await fetch('/api/auth/config');
      if (!response.ok) {
        throw new Error(
          response.status >= 500
            ? `API server error (${response.status}) — restart with: pnpm dev`
            : `Auth config unavailable (${response.status})`,
        );
      }
      const data = (await response.json()) as IAuthConfig;
      config.value = data;
      return data;
    } catch (e) {
      throw toAuthConfigError(e);
    }
  }

  async function init(): Promise<void> {
    error.value = null;
    try {
      const authConfig = await loadConfig();

      if (!authConfig.enabled) {
        authenticated.value = true;
        await refreshDevUser().catch(() => undefined);
        ready.value = true;
        return;
      }

      keycloakInstance = new Keycloak({
        url: authConfig.keycloakUrl,
        realm: authConfig.realm,
        clientId: authConfig.clientId,
      });

      const loggedIn = await keycloakInstance.init({
        onLoad: 'check-sso',
        pkceMethod: 'S256',
        checkLoginIframe: false,
      });

      authenticated.value = loggedIn;

      if (loggedIn) {
        await refreshUser();
      }
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e);
    } finally {
      ready.value = true;
    }
  }

  async function refreshDevUser(): Promise<void> {
    const response = await fetch('/api/auth/me');
    if (!response.ok) {
      throw new Error(`Failed to load dev user: ${response.status}`);
    }
    const data = (await response.json()) as { user: IAuthUser };
    user.value = data.user;
  }

  async function refreshUser(): Promise<void> {
    const token = getAccessToken();
    if (!token) {
      user.value = null;
      return;
    }

    const response = await fetch('/api/auth/me', {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to load user profile: ${response.status}`);
    }

    const data = (await response.json()) as { user: IAuthUser };
    user.value = data.user;
  }

  function getAccessToken(): string | null {
    return keycloakInstance?.token ?? null;
  }

  async function login(): Promise<void> {
    if (!keycloakInstance) return;
    await keycloakInstance.login();
  }

  async function logout(): Promise<void> {
    if (!keycloakInstance) return;
    user.value = null;
    authenticated.value = false;
    await keycloakInstance.logout({ redirectUri: window.location.origin });
  }

  async function ensureFreshToken(): Promise<string | null> {
    if (!config.value?.enabled) return null;
    if (!keycloakInstance) return null;

    try {
      await Promise.race([
        keycloakInstance.updateToken(30),
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error('Token refresh timed out')), 8000);
        }),
      ]);
      return keycloakInstance.token ?? null;
    } catch {
      authenticated.value = false;
      user.value = null;
      return null;
    }
  }

  return {
    config,
    user,
    ready,
    authenticated,
    error,
    init,
    login,
    logout,
    getAccessToken,
    ensureFreshToken,
    refreshUser,
    refreshDevUser,
  };
});

function toAuthConfigError(error: unknown): Error {
  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    if (
      message === 'failed to fetch' ||
      message.includes('networkerror') ||
      message.includes('load failed')
    ) {
      return new Error(
        'Cannot reach the API. Start Docker and the dev server: docker compose up -d && pnpm dev',
      );
    }
    return error;
  }
  return new Error(String(error));
}
