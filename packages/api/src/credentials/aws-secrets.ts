import {
  CreateSecretCommand,
  DeleteSecretCommand,
  GetSecretValueCommand,
  PutSecretValueCommand,
  SecretsManagerClient,
} from '@aws-sdk/client-secrets-manager';
import type { CredentialType, ICredentialData } from '@n8n-rebuild/shared';
import { externalSecretsConfig } from './config.js';

let client: SecretsManagerClient | null = null;

function getClient(): SecretsManagerClient {
  if (!client) {
    client = new SecretsManagerClient({
      region: externalSecretsConfig.aws.region,
      ...(externalSecretsConfig.aws.endpoint
        ? { endpoint: externalSecretsConfig.aws.endpoint }
        : {}),
    });
  }
  return client;
}

export async function writeAwsSecret(secretId: string, data: Record<string, unknown>): Promise<void> {
  const secretString = JSON.stringify(data);
  try {
    await getClient().send(
      new PutSecretValueCommand({
        SecretId: secretId,
        SecretString: secretString,
      }),
    );
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    if (name === 'ResourceNotFoundException') {
      await getClient().send(
        new CreateSecretCommand({
          Name: secretId,
          SecretString: secretString,
        }),
      );
      return;
    }
    throw error;
  }
}

export async function readAwsSecret(
  secretId: string,
  type: CredentialType,
): Promise<ICredentialData> {
  const response = await getClient().send(
    new GetSecretValueCommand({ SecretId: secretId }),
  );

  if (!response.SecretString) {
    throw new Error(`AWS secret empty: ${secretId}`);
  }

  const data = JSON.parse(response.SecretString) as Record<string, unknown>;
  return { type, ...data } as ICredentialData;
}

export async function deleteAwsSecret(secretId: string): Promise<void> {
  try {
    await getClient().send(
      new DeleteSecretCommand({
        SecretId: secretId,
        ForceDeleteWithoutRecovery: true,
      }),
    );
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    if (name === 'ResourceNotFoundException') return;
    throw error;
  }
}
