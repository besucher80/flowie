import { computed } from 'vue';
import { storeToRefs } from 'pinia';
import { useAuthStore } from '../stores/auth';

export function usePermissions() {
  const authStore = useAuthStore();
  const { user, config } = storeToRefs(authStore);

  const isViewer = computed(
    () => Boolean(config.value?.enabled && user.value?.role === 'viewer'),
  );

  const canEdit = computed(() => !isViewer.value);

  const canCreateWorkflow = computed(() => {
    if (!config.value?.enabled) return true;
    const role = user.value?.role;
    return role === 'admin' || role === 'editor';
  });

  const canRunWorkflow = computed(() => !isViewer.value);

  return {
    isViewer,
    canEdit,
    canCreateWorkflow,
    canRunWorkflow,
  };
}
