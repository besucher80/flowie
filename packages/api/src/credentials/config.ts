export type ExternalSecretsProvider = 'local' | 'vault' | 'aws';

export interface ExternalSecretsConfig {
  provider: ExternalSecretsProvider;
  vault: {
    addr: string;
    token: string;
    mount: string;
    prefix: string;
  };
  aws: {
    region: string;
    prefix: string;
    endpoint?: string;
  };
}

function resolveProvider(): ExternalSecretsProvider {
  const value = process.env.EXTERNAL_SECRETS_PROVIDER ?? 'local';
  if (value === 'vault' || value === 'aws') return value;
  return 'local';
}

export const externalSecretsConfig: ExternalSecretsConfig = {
  provider: resolveProvider(),
  vault: {
    addr: process.env.VAULT_ADDR ?? 'http://localhost:8200',
    token: process.env.VAULT_TOKEN ?? '',
    mount: process.env.VAULT_MOUNT ?? 'secret',
    prefix: process.env.VAULT_SECRETS_PREFIX ?? 'n8n-rebuild/credentials',
  },
  aws: {
    region: process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? 'eu-central-1',
    prefix: process.env.AWS_SECRETS_PREFIX ?? 'n8n-rebuild/credentials',
    endpoint: process.env.AWS_SECRETS_ENDPOINT || undefined,
  },
};

export function isVaultConfigured(): boolean {
  return externalSecretsConfig.provider === 'vault' && Boolean(externalSecretsConfig.vault.token);
}

export function isAwsSecretsConfigured(): boolean {
  return externalSecretsConfig.provider === 'aws';
}

export function usesExternalSecrets(): boolean {
  return isVaultConfigured() || isAwsSecretsConfigured();
}

export function buildVaultPath(credentialId: string): string {
  return `${externalSecretsConfig.vault.prefix}/${credentialId}`;
}

export function buildAwsSecretName(credentialId: string): string {
  return `${externalSecretsConfig.aws.prefix}/${credentialId}`.replace(/[^a-zA-Z0-9/_+=.@-]/g, '-');
}
