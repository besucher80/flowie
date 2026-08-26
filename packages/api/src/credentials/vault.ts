import type { CredentialType, ICredentialData } from '@n8n-rebuild/shared';
import { externalSecretsConfig } from './config.js';

interface VaultKvResponse {
  data?: {
    data?: Record<string, unknown>;
  };
}

function vaultUrl(path: string, method: 'data' | 'metadata'): string {
  const { addr, mount } = externalSecretsConfig.vault;
  const base = addr.replace(/\/$/, '');
  return `${base}/v1/${mount}/${method}/${path}`;
}

function vaultHeaders(): HeadersInit {
  return {
    'X-Vault-Token': externalSecretsConfig.vault.token,
    'Content-Type': 'application/json',
  };
}

export async function writeVaultSecret(path: string, data: Record<string, unknown>): Promise<void> {
  const response = await fetch(vaultUrl(path, 'data'), {
    method: 'POST',
    headers: vaultHeaders(),
    body: JSON.stringify({ data }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Vault write failed (${response.status}): ${body}`);
  }
}

export async function readVaultSecret(
  path: string,
  type: CredentialType,
): Promise<ICredentialData> {
  const response = await fetch(vaultUrl(path, 'data'), {
    method: 'GET',
    headers: vaultHeaders(),
  });

  if (response.status === 404) {
    throw new Error(`Vault secret not found: ${path}`);
  }

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Vault read failed (${response.status}): ${body}`);
  }

  const payload = (await response.json()) as VaultKvResponse;
  const secretData = payload.data?.data;

  if (!secretData) {
    throw new Error(`Vault secret empty: ${path}`);
  }

  return { type, ...secretData } as ICredentialData;
}

export async function deleteVaultSecret(path: string): Promise<void> {
  const response = await fetch(vaultUrl(path, 'metadata'), {
    method: 'DELETE',
    headers: vaultHeaders(),
  });

  if (response.status === 404) {
    return;
  }

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Vault delete failed (${response.status}): ${body}`);
  }
}

export async function checkVaultConnection(): Promise<boolean> {
  const { addr, token } = externalSecretsConfig.vault;
  if (!token) return false;

  try {
    const response = await fetch(`${addr.replace(/\/$/, '')}/v1/sys/health`, {
      headers: { 'X-Vault-Token': token },
    });
    return response.ok;
  } catch {
    return false;
  }
}
