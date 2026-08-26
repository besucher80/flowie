import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  addProjectMemberSchema,
  createProjectSchema,
  updateProjectSchema,
} from '@n8n-rebuild/shared';
import { authConfig } from '../auth/config.js';
import { auditFromRequest } from '../audit/service.js';
import { canCreateProject, listAccessibleWorkflowRows } from '../projects/access.js';
import {
  addProjectMember,
  canManageProject,
  canReadProject,
  createProject,
  deleteProject,
  ensureDefaultProject,
  getProjectWithRoleForUser,
  listProjectMembers,
  listProjectsForUser,
  removeProjectMember,
  updateProject,
} from '../projects/service.js';
import { mapWorkflowRow } from '../services/workflow-runner.js';

function forbidden(reply: FastifyReply) {
  return reply.status(403).send({ error: 'Forbidden' });
}

export async function registerProjectRoutes(app: FastifyInstance) {
  app.get('/projects', async (request) => {
    if (!authConfig.enabled || request.user.role === 'admin') {
      await ensureDefaultProject(request.user);
    }

    return listProjectsForUser(request.user);
  });

  app.post('/projects', async (request, reply) => {
    if (!canCreateProject(request.user)) return forbidden(reply);

    const parsed = createProjectSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const project = await createProject(parsed.data, request.user);

    await auditFromRequest(request, {
      action: 'project.create',
      resourceType: 'project',
      resourceId: project.id,
      resourceName: project.name,
    });

    return reply.status(201).send(project);
  });

  app.get<{ Params: { id: string } }>('/projects/:id', async (request, reply) => {
    const project = await getProjectWithRoleForUser(request.user, request.params.id);
    if (!project) return reply.status(404).send({ error: 'Project not found' });
    return project;
  });

  app.put<{ Params: { id: string } }>('/projects/:id', async (request, reply) => {
    if (!(await canManageProject(request.user, request.params.id))) return forbidden(reply);

    const parsed = updateProjectSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const updated = await updateProject(request.params.id, parsed.data);
    if (!updated) return reply.status(404).send({ error: 'Project not found' });

    await auditFromRequest(request, {
      action: 'project.update',
      resourceType: 'project',
      resourceId: updated.id,
      resourceName: updated.name,
    });

    return updated;
  });

  app.delete<{ Params: { id: string } }>('/projects/:id', async (request, reply) => {
    if (!(await canManageProject(request.user, request.params.id))) return forbidden(reply);

    const project = await getProjectWithRoleForUser(request.user, request.params.id);
    if (!project) return reply.status(404).send({ error: 'Project not found' });

    await deleteProject(request.params.id);

    await auditFromRequest(request, {
      action: 'project.delete',
      resourceType: 'project',
      resourceId: project.id,
      resourceName: project.name,
    });

    return reply.status(204).send();
  });

  app.get<{ Params: { id: string } }>('/projects/:id/workflows', async (request, reply) => {
    if (!(await canReadProject(request.user, request.params.id))) return forbidden(reply);

    const rows = await listAccessibleWorkflowRows(request.user, request.params.id);
    return rows.map(mapWorkflowRow);
  });

  app.get<{ Params: { id: string } }>('/projects/:id/members', async (request, reply) => {
    if (!(await canReadProject(request.user, request.params.id))) return forbidden(reply);
    return listProjectMembers(request.params.id);
  });

  app.post<{ Params: { id: string } }>('/projects/:id/members', async (request, reply) => {
    if (!(await canManageProject(request.user, request.params.id))) return forbidden(reply);

    const parsed = addProjectMemberSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const member = await addProjectMember(request.params.id, parsed.data);
    if (!member) return reply.status(404).send({ error: 'User not found' });

    return reply.status(201).send(member);
  });

  app.delete<{ Params: { id: string; userId: string } }>(
    '/projects/:id/members/:userId',
    async (request, reply) => {
      if (!(await canManageProject(request.user, request.params.id))) return forbidden(reply);

      const removed = await removeProjectMember(request.params.id, request.params.userId);
      if (!removed) return reply.status(404).send({ error: 'Member not found' });

      return reply.status(204).send();
    },
  );
}
