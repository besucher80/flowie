import { and, desc, eq, gte, lte } from 'drizzle-orm';
import type { AuditAction, AuditResourceType, IAuditEvent, IAuthUser } from '@n8n-rebuild/shared';
import type { FastifyRequest } from 'fastify';
import { db } from '../db/index.js';
import { auditEvents } from '../db/schema.js';

export interface AuditEventInput {
  user?: Pick<IAuthUser, 'id' | 'displayName'> | null;
  userDisplayName?: string | null;
  action: AuditAction;
  resourceType: AuditResourceType;
  resourceId?: string | null;
  resourceName?: string | null;
  metadata?: Record<string, unknown>;
  requestId?: string | null;
}

function mapAuditRow(row: typeof auditEvents.$inferSelect): IAuditEvent {
  return {
    id: row.id,
    userId: row.userId ?? null,
    userDisplayName: row.userDisplayName ?? null,
    action: row.action,
    resourceType: row.resourceType,
    resourceId: row.resourceId ?? null,
    resourceName: row.resourceName ?? null,
    metadata: row.metadata ?? {},
    requestId: row.requestId ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function recordAuditEvent(input: AuditEventInput): Promise<void> {
  try {
    await db.insert(auditEvents).values({
      userId: input.user?.id ?? null,
      userDisplayName: input.user?.displayName ?? input.userDisplayName ?? null,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId ?? null,
      resourceName: input.resourceName ?? null,
      metadata: input.metadata ?? {},
      requestId: input.requestId ?? null,
    });
  } catch (error) {
    console.error('Failed to record audit event:', error);
  }
}

export function auditFromRequest(
  request: FastifyRequest,
  input: Omit<AuditEventInput, 'user' | 'requestId'>,
): Promise<void> {
  return recordAuditEvent({
    ...input,
    user: request.user,
    requestId: request.requestId,
  });
}

export async function listAuditEvents(filters: {
  from?: Date;
  to?: Date;
  userId?: string;
  limit?: number;
}): Promise<IAuditEvent[]> {
  const conditions = [];
  if (filters.from) conditions.push(gte(auditEvents.createdAt, filters.from));
  if (filters.to) conditions.push(lte(auditEvents.createdAt, filters.to));
  if (filters.userId) conditions.push(eq(auditEvents.userId, filters.userId));

  const rows = await db
    .select()
    .from(auditEvents)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(auditEvents.createdAt))
    .limit(filters.limit ?? 200);

  return rows.map(mapAuditRow);
}

export async function recordExecutionStart(options: {
  request?: FastifyRequest | null;
  workflow: { id: string; name: string };
  executionId: string;
  source: 'api' | 'api-dry-run' | 'webhook' | 'cron';
}): Promise<void> {
  await recordAuditEvent({
    user: options.request?.user ?? null,
    userDisplayName: options.request ? undefined : 'system',
    requestId: options.request?.requestId ?? null,
    action: 'workflow.execute',
    resourceType: 'execution',
    resourceId: options.executionId,
    resourceName: options.workflow.name,
    metadata: {
      workflowId: options.workflow.id,
      source: options.source,
      dryRun: options.source === 'api-dry-run',
    },
  });
}
