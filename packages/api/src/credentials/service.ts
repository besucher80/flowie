import { and, eq } from 'drizzle-orm';
import type {
  CreateCredentialInput,
  CredentialType,
  ICredential,
  ICredentialData,
  UpdateCredentialInput,
} from '@n8n-rebuild/shared';
import { db } from '../db/index.js';
import { credentials } from '../db/schema.js';
import { recordAuditEvent } from '../audit/service.js';
import {
  buildAwsSecretName,
  buildVaultPath,
  externalSecretsConfig,
  isAwsSecretsConfigured,
  isVaultConfigured,
  usesExternalSecrets,
} from './config.js';
import { decryptCredentialData, encryptCredentialData } from './crypto.js';
import { deleteAwsSecret, readAwsSecret, writeAwsSecret } from './aws-secrets.js';
import { deleteVaultSecret, readVaultSecret, writeVaultSecret } from './vault.js';

export function mapCredentialRow(row: typeof credentials.$inferSelect): ICredential {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    ownerId: row.ownerId ?? null,
    vaultPath: row.vaultPath ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function buildStoredData(type: CredentialType, data: Record<string, unknown>) {
  return { type, ...data };
}

function externalPathFor(credentialId: string): string | null {
  if (isVaultConfigured()) return buildVaultPath(credentialId);
  if (isAwsSecretsConfigured()) return buildAwsSecretName(credentialId);
  return null;
}

async function writeExternalSecret(path: string, data: Record<string, unknown>): Promise<void> {
  if (isVaultConfigured()) {
    await writeVaultSecret(path, data);
    return;
  }
  if (isAwsSecretsConfigured()) {
    await writeAwsSecret(path, data);
  }
}

async function readExternalSecret(path: string, type: CredentialType): Promise<ICredentialData> {
  if (path.startsWith(externalSecretsConfig.aws.prefix) || isAwsSecretsConfigured()) {
    if (isAwsSecretsConfigured()) {
      return readAwsSecret(path, type);
    }
  }
  return readVaultSecret(path, type);
}

async function deleteExternalSecret(path: string): Promise<void> {
  if (isAwsSecretsConfigured()) {
    await deleteAwsSecret(path);
    return;
  }
  if (isVaultConfigured()) {
    await deleteVaultSecret(path);
  }
}

export async function listCredentials(ownerId?: string | null): Promise<ICredential[]> {
  const rows =
    ownerId !== undefined && ownerId !== null
      ? await db.select().from(credentials).where(eq(credentials.ownerId, ownerId))
      : await db.select().from(credentials);

  return rows.map(mapCredentialRow);
}

export async function getCredentialById(id: string): Promise<ICredential | null> {
  const [row] = await db.select().from(credentials).where(eq(credentials.id, id));
  return row ? mapCredentialRow(row) : null;
}

export async function createCredential(
  input: CreateCredentialInput,
  ownerId: string | null,
): Promise<ICredential> {
  const id = crypto.randomUUID();
  const useExternal = usesExternalSecrets();
  const vaultPath = useExternal ? externalPathFor(id) : null;

  if (useExternal && vaultPath) {
    await writeExternalSecret(vaultPath, input.data as Record<string, unknown>);
  }

  const encryptedData =
    useExternal ? null : encryptCredentialData(buildStoredData(input.type, input.data));

  const [row] = await db
    .insert(credentials)
    .values({
      id,
      name: input.name,
      type: input.type,
      encryptedData,
      vaultPath,
      ownerId,
    })
    .returning();

  return mapCredentialRow(row);
}

export async function updateCredential(
  id: string,
  input: UpdateCredentialInput,
  existing: typeof credentials.$inferSelect,
): Promise<ICredential | null> {
  const updates: Partial<typeof credentials.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (input.name !== undefined) {
    updates.name = input.name;
  }

  if (input.data !== undefined) {
    if (existing.vaultPath) {
      await writeExternalSecret(existing.vaultPath, input.data as Record<string, unknown>);
    } else if (existing.encryptedData) {
      updates.encryptedData = encryptCredentialData(
        buildStoredData(existing.type, input.data),
      );
    } else {
      throw new Error('Credential has no storage backend');
    }
  }

  const [row] = await db
    .update(credentials)
    .set(updates)
    .where(eq(credentials.id, id))
    .returning();

  return row ? mapCredentialRow(row) : null;
}

export async function deleteCredential(id: string): Promise<boolean> {
  const [existing] = await db.select().from(credentials).where(eq(credentials.id, id));
  if (!existing) return false;

  if (existing.vaultPath) {
    await deleteExternalSecret(existing.vaultPath);
  }

  const result = await db.delete(credentials).where(eq(credentials.id, id)).returning();
  return result.length > 0;
}

export async function resolveCredentialData(
  credentialId: string,
  workflowOwnerId: string | null,
): Promise<ICredentialData> {
  const [row] = await db.select().from(credentials).where(eq(credentials.id, credentialId));
  if (!row) {
    throw new Error(`Credential not found: ${credentialId}`);
  }

  if (workflowOwnerId && row.ownerId && row.ownerId !== workflowOwnerId) {
    throw new Error(`Credential ${credentialId} is not accessible for this workflow`);
  }

  if (!workflowOwnerId && row.ownerId) {
    throw new Error(`Credential ${credentialId} requires an authenticated workflow owner`);
  }

  let data: ICredentialData;

  if (row.vaultPath) {
    data = await readExternalSecret(row.vaultPath, row.type);
  } else if (row.encryptedData) {
    const decrypted = decryptCredentialData<
      Omit<ICredentialData, 'type'> & { type: CredentialType }
    >(row.encryptedData);

    if (decrypted.type !== row.type) {
      throw new Error(`Credential type mismatch for ${credentialId}`);
    }
    data = decrypted as ICredentialData;
  } else {
    throw new Error(`Credential ${credentialId} has no stored secret data`);
  }

  void recordAuditEvent({
    userDisplayName: 'system',
    action: 'credential.access',
    resourceType: 'credential',
    resourceId: row.id,
    resourceName: row.name,
    metadata: { workflowOwnerId, type: row.type },
  });

  return data;
}

export async function credentialBelongsToOwner(
  credentialId: string,
  ownerId: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: credentials.id })
    .from(credentials)
    .where(and(eq(credentials.id, credentialId), eq(credentials.ownerId, ownerId)));

  return Boolean(row);
}

export function getCredentialsConfig() {
  const storage = isAwsSecretsConfigured()
    ? 'aws'
    : isVaultConfigured()
      ? 'vault'
      : 'local';

  return {
    provider: externalSecretsConfig.provider,
    vaultConfigured: isVaultConfigured(),
    awsConfigured: isAwsSecretsConfigured(),
    storage,
  };
}
