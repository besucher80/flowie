import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { resolveExpressions } from '@n8n-rebuild/shared';
import type { INodeExecutionData } from '@n8n-rebuild/shared';
import { getAllNodeTypes } from '@n8n-rebuild/nodes';
import { createWorkflowSchema, updateWorkflowSchema, createCredentialSchema, updateCredentialSchema } from '@n8n-rebuild/shared';
import { authConfig } from '../auth/config.js';
import { getBinaryStorageStatus } from '../binary/config.js';
import { auditFromRequest, listAuditEvents, recordExecutionStart } from '../audit/service.js';
import {
  canCreateCredential,
  canCreateWorkflow,
  canReadCredential,
  canWriteCredential,
} from '../auth/rbac.js';
import {
  canAccessWorkflow,
  listAccessibleWorkflowRows,
} from '../projects/access.js';
import { ensureDefaultProject } from '../projects/service.js';
import {
  createCredential,
  deleteCredential,
  mapCredentialRow,
  resolveCredentialData,
  updateCredential,
  getCredentialsConfig,
} from '../credentials/service.js';
import { cronScheduler } from '../services/cron-scheduler.js';
import { enqueueWorkflowExecution, startExecutionWorker } from '../services/execution-queue.js';
import {
  cancelWebhookResponse,
  createWebhookResponseChannel,
  hasPendingWebhookResponse,
} from '../services/webhook-response-channel.js';
import { mapWorkflowRow } from '../services/workflow-runner.js';
import {
  createWorkflowSnapshot,
  getWorkflowSnapshot,
  listWorkflowSnapshots,
  restoreWorkflowSnapshot,
} from '../services/workflow-snapshots.js';
import {
  findWebhookNode,
  webhookRegistry,
} from '../services/webhook-registry.js';
import {
  getTemplateById,
  listTemplates,
  materializeTemplateWorkflow,
} from '../services/templates.js';
import {
  listWorkflowTestSuites,
  recordWorkflowTest,
  runWorkflowTestSuite,
} from '../services/workflow-tests.js';
import { db } from '../db/index.js';
import { credentials, executions, workflows } from '../db/schema.js';

async function refreshActivations(): Promise<void> {
  await Promise.all([webhookRegistry.refresh(), cronScheduler.refresh()]);
}

function forbidden(reply: FastifyReply) {
  return reply.status(403).send({ error: 'Forbidden' });
}

function requireAdmin(request: FastifyRequest, reply: FastifyReply): boolean {
  if (!authConfig.enabled) return true;
  if (request.user.role !== 'admin') {
    void forbidden(reply);
    return false;
  }
  return true;
}

export async function registerRoutes(app: FastifyInstance) {
  app.get('/health', async () => ({
    status: 'ok',
    webhooks: webhookRegistry.list().length,
    authEnabled: authConfig.enabled,
    binaryStorage: getBinaryStorageStatus(),
    otelEnabled: process.env.OTEL_ENABLED === 'true',
  }));

  app.get('/auth/config', async () => ({
    enabled: authConfig.enabled,
    keycloakUrl: authConfig.keycloakUrl,
    realm: authConfig.realm,
    clientId: authConfig.clientId,
  }));

  app.get('/auth/me', async (request, reply) => {
    if (!authConfig.enabled) {
      return {
        authenticated: false,
        user: request.user,
      };
    }

    if (!request.headers.authorization) {
      return reply.status(401).send({ error: 'Authentication required' });
    }

    return {
      authenticated: true,
      user: request.user,
    };
  });

  app.get('/audit', async (request, reply) => {
    if (!requireAdmin(request, reply)) return;

    const querySchema = z.object({
      from: z.string().datetime().optional(),
      to: z.string().datetime().optional(),
      user: z.string().uuid().optional(),
      limit: z.coerce.number().int().min(1).max(500).optional(),
    });

    const parsed = querySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    return listAuditEvents({
      from: parsed.data.from ? new Date(parsed.data.from) : undefined,
      to: parsed.data.to ? new Date(parsed.data.to) : undefined,
      userId: parsed.data.user,
      limit: parsed.data.limit,
    });
  });

  app.get('/nodes', async () => {
    return getAllNodeTypes().map((node) => node.description);
  });

  app.get('/templates', async () => listTemplates());

  app.get<{ Params: { id: string } }>('/templates/:id', async (request, reply) => {
    const template = await getTemplateById(request.params.id);
    if (!template) return reply.status(404).send({ error: 'Template not found' });
    return template;
  });

  app.post<{ Params: { id: string } }>(
    '/workflows/from-template/:id',
    async (request, reply) => {
      if (!canCreateWorkflow(request.user)) return forbidden(reply);

      const template = await getTemplateById(request.params.id);
      if (!template) return reply.status(404).send({ error: 'Template not found' });

      const bodySchema = z.object({
        name: z.string().min(1).max(255).optional(),
        projectId: z.string().uuid().nullable().optional(),
      });
      const parsedBody = bodySchema.safeParse(request.body ?? {});
      if (!parsedBody.success) {
        return reply.status(400).send({ error: parsedBody.error.flatten() });
      }

      const materialized = materializeTemplateWorkflow(template, {
        name: parsedBody.data.name,
        projectId: parsedBody.data.projectId,
      });

      const parsed = createWorkflowSchema.safeParse(materialized);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.flatten() });
      }

      const [row] = await db
        .insert(workflows)
        .values({
          name: parsed.data.name,
          nodes: parsed.data.nodes,
          connections: parsed.data.connections,
          settings: parsed.data.settings ?? {},
          ownerId: authConfig.enabled ? request.user.id : null,
          projectId: parsed.data.projectId ?? null,
        })
        .returning();

      await refreshActivations();

      await auditFromRequest(request, {
        action: 'workflow.create',
        resourceType: 'workflow',
        resourceId: row.id,
        resourceName: row.name,
        metadata: { fromTemplate: template.id },
      });

      return reply.status(201).send(mapWorkflowRow(row));
    },
  );

  app.post('/expressions/evaluate', async (request, reply) => {
    const schema = z.object({
      value: z.unknown(),
      json: z.record(z.unknown()).default({}),
      binary: z.record(z.unknown()).default({}),
      itemIndex: z.number().int().min(0).default(0),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    try {
      const result = resolveExpressions(parsed.data.value, {
        json: parsed.data.json,
        itemIndex: parsed.data.itemIndex,
        binary: parsed.data.binary as Record<string, import('@n8n-rebuild/shared').IBinaryData>,
      });
      return { result };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return reply.status(400).send({ error: message });
    }
  });

  app.all<{ Params: { path: string } }>(
    '/webhook/:path',
    async (request: FastifyRequest<{ Params: { path: string } }>, reply: FastifyReply) => {
      const route = webhookRegistry.resolve(request.params.path);
      if (!route) {
        return reply.status(404).send({ error: 'Webhook not found' });
      }

      const allowed = route.httpMethod === 'ANY' || route.httpMethod === request.method;
      if (!allowed) {
        return reply.status(405).send({ error: `Method ${request.method} not allowed` });
      }

      const [row] = await db.select().from(workflows).where(eq(workflows.id, route.workflowId));
      if (!row) {
        return reply.status(404).send({ error: 'Workflow not found' });
      }

      const workflow = mapWorkflowRow(row);
      const webhookNode = findWebhookNode(workflow, route.nodeId);
      if (!webhookNode) {
        return reply.status(404).send({ error: 'Webhook node not found' });
      }

      const triggerItems: INodeExecutionData[] = [
        {
          json: {
            method: request.method,
            path: route.path,
            headers: request.headers,
            query: request.query,
            body: request.body ?? null,
            params: request.params,
          },
        },
      ];

      const hasRespondNode = workflow.nodes.some((node) => node.type === 'respondToWebhook');
      const webhookResponseToken = hasRespondNode ? crypto.randomUUID() : undefined;
      const responsePromise = webhookResponseToken
        ? createWebhookResponseChannel(webhookResponseToken)
        : null;

      const execution = await enqueueWorkflowExecution(workflow, {
        triggerNodeId: route.nodeId,
        triggerItems,
        ...(webhookResponseToken ? { webhookResponseToken } : {}),
      });

      await recordExecutionStart({
        request,
        workflow,
        executionId: execution.id,
        source: 'webhook',
      });

      if (responsePromise && webhookResponseToken) {
        if (hasPendingWebhookResponse(webhookResponseToken)) {
          cancelWebhookResponse(
            webhookResponseToken,
            'Respond to Webhook node did not run',
          );
        } else {
          const custom = await responsePromise;
          if (custom.headers) {
            for (const [key, value] of Object.entries(custom.headers)) {
              void reply.header(key, value);
            }
          }
          return reply.status(custom.statusCode).send(custom.body);
        }
      }

      return {
        executionId: execution.id,
        status: execution.status,
        error: execution.error,
      };
    },
  );

  app.get('/workflows', async (request) => {
    if (!authConfig.enabled) {
      await ensureDefaultProject(request.user);
    }

    const projectId =
      typeof request.query === 'object' &&
      request.query !== null &&
      'projectId' in request.query &&
      typeof request.query.projectId === 'string'
        ? request.query.projectId
        : undefined;

    const rows = await listAccessibleWorkflowRows(request.user, projectId);
    return rows.map(mapWorkflowRow);
  });

  app.get<{ Params: { id: string } }>('/workflows/:id', async (request, reply) => {
    const [row] = await db.select().from(workflows).where(eq(workflows.id, request.params.id));
    if (!row) return reply.status(404).send({ error: 'Workflow not found' });
    if (!(await canAccessWorkflow(request.user, row, 'read'))) return forbidden(reply);
    return mapWorkflowRow(row);
  });

  app.post('/workflows', async (request, reply) => {
    if (!canCreateWorkflow(request.user)) return forbidden(reply);

    const parsed = createWorkflowSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const [row] = await db
      .insert(workflows)
      .values({
        name: parsed.data.name,
        nodes: parsed.data.nodes,
        connections: parsed.data.connections,
        settings: parsed.data.settings ?? {},
        ownerId: authConfig.enabled ? request.user.id : null,
        projectId: parsed.data.projectId ?? null,
      })
      .returning();

    await refreshActivations();

    await auditFromRequest(request, {
      action: 'workflow.create',
      resourceType: 'workflow',
      resourceId: row.id,
      resourceName: row.name,
    });

    return reply.status(201).send(mapWorkflowRow(row));
  });

  app.put<{ Params: { id: string } }>('/workflows/:id', async (request, reply) => {
    const parsed = updateWorkflowSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const [existing] = await db
      .select()
      .from(workflows)
      .where(eq(workflows.id, request.params.id));

    if (!existing) return reply.status(404).send({ error: 'Workflow not found' });
    if (!(await canAccessWorkflow(request.user, existing, 'write'))) return forbidden(reply);

    await createWorkflowSnapshot(existing, request.user);

    const [row] = await db
      .update(workflows)
      .set({
        ...(parsed.data.name !== undefined && { name: parsed.data.name }),
        ...(parsed.data.nodes !== undefined && { nodes: parsed.data.nodes }),
        ...(parsed.data.connections !== undefined && { connections: parsed.data.connections }),
        ...(parsed.data.settings !== undefined && { settings: parsed.data.settings }),
        ...(parsed.data.projectId !== undefined && { projectId: parsed.data.projectId }),
        updatedAt: new Date(),
      })
      .where(eq(workflows.id, request.params.id))
      .returning();

    await refreshActivations();

    await auditFromRequest(request, {
      action: 'workflow.update',
      resourceType: 'workflow',
      resourceId: row.id,
      resourceName: row.name,
    });

    return mapWorkflowRow(row);
  });

  app.get<{ Params: { id: string } }>('/workflows/:id/snapshots', async (request, reply) => {
    const [existing] = await db
      .select()
      .from(workflows)
      .where(eq(workflows.id, request.params.id));

    if (!existing) return reply.status(404).send({ error: 'Workflow not found' });
    if (!(await canAccessWorkflow(request.user, existing, 'read'))) return forbidden(reply);

    return listWorkflowSnapshots(request.params.id);
  });

  app.get<{ Params: { id: string; snapshotId: string } }>(
    '/workflows/:id/snapshots/:snapshotId',
    async (request, reply) => {
      const [existing] = await db
        .select()
        .from(workflows)
        .where(eq(workflows.id, request.params.id));

      if (!existing) return reply.status(404).send({ error: 'Workflow not found' });
      if (!(await canAccessWorkflow(request.user, existing, 'read'))) return forbidden(reply);

      const snapshot = await getWorkflowSnapshot(request.params.id, request.params.snapshotId);
      if (!snapshot) return reply.status(404).send({ error: 'Snapshot not found' });
      return snapshot;
    },
  );

  app.post<{ Params: { id: string; snapshotId: string } }>(
    '/workflows/:id/snapshots/:snapshotId/restore',
    async (request, reply) => {
      const [existing] = await db
        .select()
        .from(workflows)
        .where(eq(workflows.id, request.params.id));

      if (!existing) return reply.status(404).send({ error: 'Workflow not found' });
      if (!(await canAccessWorkflow(request.user, existing, 'write'))) return forbidden(reply);

      await createWorkflowSnapshot(existing, request.user);
      const restored = await restoreWorkflowSnapshot(request.params.id, request.params.snapshotId);
      if (!restored) return reply.status(404).send({ error: 'Snapshot not found' });

      await refreshActivations();

      await auditFromRequest(request, {
        action: 'workflow.update',
        resourceType: 'workflow',
        resourceId: restored.id,
        resourceName: restored.name,
        metadata: { restoredFromSnapshotId: request.params.snapshotId },
      });

      return restored;
    },
  );

  app.delete<{ Params: { id: string } }>('/workflows/:id', async (request, reply) => {
    const [existing] = await db
      .select()
      .from(workflows)
      .where(eq(workflows.id, request.params.id));

    if (!existing) return reply.status(404).send({ error: 'Workflow not found' });
    if (!(await canAccessWorkflow(request.user, existing, 'write'))) return forbidden(reply);

    await db.delete(workflows).where(eq(workflows.id, request.params.id));
    await refreshActivations();

    await auditFromRequest(request, {
      action: 'workflow.delete',
      resourceType: 'workflow',
      resourceId: existing.id,
      resourceName: existing.name,
    });

    return reply.status(204).send();
  });

  app.post<{ Params: { id: string }; Body: { dryRun?: boolean } }>(
    '/workflows/:id/execute',
    async (request, reply) => {
      const [row] = await db.select().from(workflows).where(eq(workflows.id, request.params.id));
      if (!row) return reply.status(404).send({ error: 'Workflow not found' });
      if (!(await canAccessWorkflow(request.user, row, 'execute'))) return forbidden(reply);

      const bodySchema = z.object({ dryRun: z.boolean().optional() }).optional();
      const parsedBody = bodySchema.safeParse(request.body ?? {});
      if (!parsedBody.success) {
        return reply.status(400).send({ error: parsedBody.error.flatten() });
      }

      const workflow = mapWorkflowRow(row);
      const execution = await enqueueWorkflowExecution(workflow, {
        dryRun: parsedBody.data?.dryRun,
      });

      await recordExecutionStart({
        request,
        workflow,
        executionId: execution.id,
        source: parsedBody.data?.dryRun ? 'api-dry-run' : 'api',
      });

      return execution;
    },
  );

  app.get<{ Params: { id: string } }>('/workflows/:id/executions', async (request, reply) => {
    const [existing] = await db
      .select()
      .from(workflows)
      .where(and(eq(workflows.id, request.params.id)));

    if (!existing) return reply.status(404).send({ error: 'Workflow not found' });
    if (!(await canAccessWorkflow(request.user, existing, 'read'))) return forbidden(reply);

    const rows = await db
      .select()
      .from(executions)
      .where(eq(executions.workflowId, request.params.id))
      .orderBy(executions.startedAt);

    return rows.map((row) => ({
      id: row.id,
      workflowId: row.workflowId,
      status: row.status,
      results: row.results,
      outbound: (row.outbound as unknown[]) ?? [],
      error: row.error ?? undefined,
      startedAt: row.startedAt.toISOString(),
      finishedAt: row.finishedAt?.toISOString(),
    }));
  });

  app.get('/credentials/config', async () => getCredentialsConfig());

  app.get('/binary/config', async () => getBinaryStorageStatus());

  app.get('/credentials', async (request) => {
    const rows =
      authConfig.enabled && request.user.role !== 'admin'
        ? await db.select().from(credentials).orderBy(credentials.updatedAt)
        : await db.select().from(credentials).orderBy(credentials.updatedAt);

    const visible =
      authConfig.enabled && request.user.role !== 'admin'
        ? rows.filter((row) => canReadCredential(request.user, row.ownerId))
        : rows;

    return visible.map(mapCredentialRow);
  });

  app.get<{ Params: { id: string } }>('/credentials/:id', async (request, reply) => {
    const [row] = await db.select().from(credentials).where(eq(credentials.id, request.params.id));
    if (!row) return reply.status(404).send({ error: 'Credential not found' });
    if (!canReadCredential(request.user, row.ownerId)) return forbidden(reply);
    return mapCredentialRow(row);
  });

  app.post('/credentials', async (request, reply) => {
    if (!canCreateCredential(request.user)) return forbidden(reply);

    const parsed = createCredentialSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const credential = await createCredential(
      parsed.data,
      authConfig.enabled ? request.user.id : null,
    );

    await auditFromRequest(request, {
      action: 'credential.create',
      resourceType: 'credential',
      resourceId: credential.id,
      resourceName: credential.name,
      metadata: { type: credential.type },
    });

    return reply.status(201).send(credential);
  });

  app.put<{ Params: { id: string } }>('/credentials/:id', async (request, reply) => {
    const parsed = updateCredentialSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const [existing] = await db
      .select()
      .from(credentials)
      .where(eq(credentials.id, request.params.id));

    if (!existing) return reply.status(404).send({ error: 'Credential not found' });
    if (!canWriteCredential(request.user, existing.ownerId)) return forbidden(reply);

    const credential = await updateCredential(request.params.id, parsed.data, existing);
    if (!credential) return reply.status(404).send({ error: 'Credential not found' });

    await auditFromRequest(request, {
      action: 'credential.update',
      resourceType: 'credential',
      resourceId: credential.id,
      resourceName: credential.name,
    });

    return credential;
  });

  app.delete<{ Params: { id: string } }>('/credentials/:id', async (request, reply) => {
    const [existing] = await db
      .select()
      .from(credentials)
      .where(eq(credentials.id, request.params.id));

    if (!existing) return reply.status(404).send({ error: 'Credential not found' });
    if (!canWriteCredential(request.user, existing.ownerId)) return forbidden(reply);

    await deleteCredential(request.params.id);

    await auditFromRequest(request, {
      action: 'credential.delete',
      resourceType: 'credential',
      resourceId: existing.id,
      resourceName: existing.name,
    });

    return reply.status(204).send();
  });

  app.get('/workflow-tests', async () => listWorkflowTestSuites());

  app.post('/workflow-tests/record', async (request, reply) => {
    const schema = z.object({
      slug: z.string().min(1).max(64),
      caseId: z.string().min(1).max(64).optional(),
      workflow: z.object({
        id: z.string(),
        name: z.string(),
        nodes: z.array(z.any()),
        connections: z.array(z.any()),
        settings: z.record(z.unknown()).optional(),
      }),
      execution: z.object({
        id: z.string(),
        workflowId: z.string(),
        status: z.enum(['running', 'success', 'error']),
        results: z.array(z.any()),
        outbound: z.array(z.any()).optional(),
        error: z.string().optional(),
        startedAt: z.string(),
        finishedAt: z.string().optional(),
      }),
    });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    try {
      const recorded = await recordWorkflowTest({
        slug: parsed.data.slug,
        caseId: parsed.data.caseId,
        workflow: parsed.data.workflow as import('@n8n-rebuild/shared').IWorkflow,
        execution: parsed.data.execution as import('@n8n-rebuild/shared').IWorkflowExecution,
      });
      return recorded;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return reply.status(400).send({ error: message });
    }
  });

  app.post<{ Params: { slug: string } }>('/workflow-tests/:slug/run', async (request, reply) => {
    try {
      const result = await runWorkflowTestSuite(request.params.slug);
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return reply.status(400).send({ error: message });
    }
  });
}
