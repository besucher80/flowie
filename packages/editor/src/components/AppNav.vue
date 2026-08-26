<script setup lang="ts">
import { computed } from 'vue';
import { storeToRefs } from 'pinia';
import { useAuthStore } from '../stores/auth';
import { useCredentialsStore } from '../stores/credentials';
import { useUiStore } from '../stores/ui';

const authStore = useAuthStore();
const credentialsStore = useCredentialsStore();
const uiStore = useUiStore();
const { user, config } = storeToRefs(authStore);
const { projectsOpen, paletteOpen, showEditor } = storeToRefs(uiStore);

const initials = computed(() => {
  const name = user.value?.displayName ?? 'U';
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
});

function openCredentials() {
  credentialsStore.openPanel();
}

function onAddNodes() {
  if (!showEditor.value) {
    uiStore.setTab('editor');
  }
  uiStore.togglePalette();
}
</script>

<template>
  <nav class="nav" aria-label="Main">
    <div class="nav__top">
      <button type="button" class="nav__logo" title="n8n-rebuild" aria-label="Home">
        <span class="nav__logo-mark">n8</span>
      </button>

      <button
        type="button"
        class="nav__btn"
        :class="{ 'nav__btn--active': paletteOpen }"
        title="Add node"
        @click="onAddNodes"
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M12 5v14M5 12h14" stroke-linecap="round" />
        </svg>
      </button>

      <button
        type="button"
        class="nav__btn"
        :class="{ 'nav__btn--active': projectsOpen }"
        title="Workflows"
        @click="uiStore.toggleProjects()"
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8">
          <rect x="4" y="5" width="16" height="4" rx="1.2" />
          <rect x="4" y="11" width="16" height="4" rx="1.2" />
          <rect x="4" y="17" width="10" height="2.4" rx="1.2" />
        </svg>
      </button>

      <button type="button" class="nav__btn" title="Credentials" @click="openCredentials">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8">
          <rect x="5" y="11" width="14" height="9" rx="2" />
          <path d="M8 11V8a4 4 0 018 0v3" stroke-linecap="round" />
        </svg>
      </button>
    </div>

    <div class="nav__bottom">
      <a
        class="nav__btn"
        href="https://docs.n8n.io"
        target="_blank"
        rel="noreferrer"
        title="Help"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M9.6 9.4a2.4 2.4 0 114 2.1c-.7.4-1.2.9-1.2 1.8V14" stroke-linecap="round" />
          <circle cx="12" cy="16.6" r="0.7" fill="currentColor" stroke="none" />
        </svg>
      </a>
      <template v-if="config?.enabled && user">
        <button type="button" class="nav__avatar" :title="user.displayName" @click="authStore.logout()">
          {{ initials }}
        </button>
      </template>
      <span v-else class="nav__avatar nav__avatar--guest" title="Auth off">DV</span>
    </div>
  </nav>
</template>

<style scoped>
.nav {
  width: var(--n8n-nav-width);
  min-width: var(--n8n-nav-width);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: center;
  padding: 14px 0 16px;
  background: #101010;
  border-right: 1px solid #232323;
  z-index: 40;
}

.nav__top,
.nav__bottom {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.nav__logo {
  width: 34px;
  height: 34px;
  border: none;
  border-radius: 10px;
  background: var(--n8n-cta);
  color: white;
  display: grid;
  place-items: center;
  margin-bottom: 10px;
}

.nav__logo-mark {
  font-size: 12px;
  font-weight: 800;
  letter-spacing: -0.06em;
}

.nav__btn {
  width: 38px;
  height: 38px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: #9a9a9a;
  display: grid;
  place-items: center;
  text-decoration: none;
}

.nav__btn:hover {
  background: #222;
  color: var(--n8n-text);
}

.nav__btn--active {
  background: #262626;
  color: var(--n8n-text);
}

.nav__avatar {
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 999px;
  background: #3a2a1f;
  color: #ffd7c8;
  font-size: 11px;
  font-weight: 700;
  margin-top: 4px;
}

.nav__avatar--guest {
  display: grid;
  place-items: center;
  opacity: 0.85;
}
</style>
