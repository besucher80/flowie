import { and, eq, inArray, isNull, or } from 'drizzle-orm';
import type { IAuthUser, ProjectRole } from '@n8n-rebuild/shared';
import { authConfig } from '../auth/config.js';
import {
  canExecuteWorkflow,
  canReadWorkflow,
  canWriteWorkflow,
} from '../auth/rbac.js';
import { db } from '../db/index.js';
import { projectMembers, projects, users, workflows } from '../db/schema.js';

export type WorkflowAccessAction = 'read' | 'write' | 'execute';

type WorkflowAccessRow = {
  ownerId: string | null;
  projectId: string | null;
};

function accessFromProjectRole(role: ProjectRole, action: WorkflowAccessAction): boolean {
  switch (action) {
    case 'read':
      return true;
    case 'write':
      return role === 'owner' || role === 'editor';
    case 'execute':
      return role === 'owner' || role === 'editor';
  }
}

export async function getProjectMemberRole(
  projectId: string,
  userId: string,
): Promise<ProjectRole | null> {
  const [row] = await db
    .select({ role: projectMembers.role })
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)));

  return row?.role ?? null;
}

export async function canAccessWorkflow(
  user: IAuthUser,
  workflow: WorkflowAccessRow,
  action: WorkflowAccessAction,
): Promise<boolean> {
  if (user.role === 'admin') return true;

  if (workflow.projectId) {
    const projectRole = await getProjectMemberRole(workflow.projectId, user.id);
    if (projectRole) {
      return accessFromProjectRole(projectRole, action);
    }
  }

  switch (action) {
    case 'read':
      return canReadWorkflow(user, workflow.ownerId);
    case 'write':
      return canWriteWorkflow(user, workflow.ownerId);
    case 'execute':
      return canExecuteWorkflow(user, workflow.ownerId);
  }
}

export async function listAccessibleProjectIds(user: IAuthUser): Promise<string[] | 'all'> {
  if (user.role === 'admin') return 'all';

  const rows = await db
    .select({ projectId: projectMembers.projectId })
    .from(projectMembers)
    .where(eq(projectMembers.userId, user.id));

  return rows.map((row) => row.projectId);
}

export async function listAccessibleWorkflowRows(user: IAuthUser, projectId?: string | null) {
  if (user.role === 'admin') {
    if (projectId) {
      return db
        .select()
        .from(workflows)
        .where(eq(workflows.projectId, projectId))
        .orderBy(workflows.updatedAt);
    }
    return db.select().from(workflows).orderBy(workflows.updatedAt);
  }

  const memberProjectIds = await listAccessibleProjectIds(user);
  if (memberProjectIds === 'all') {
    return [];
  }

  const owned = await db
    .select()
    .from(workflows)
    .where(eq(workflows.ownerId, user.id))
    .orderBy(workflows.updatedAt);

  const projectConditions = memberProjectIds.length
    ? [inArray(workflows.projectId, memberProjectIds)]
    : [];

  const projectWorkflows =
    projectConditions.length > 0
      ? await db
          .select()
          .from(workflows)
          .where(or(...projectConditions))
          .orderBy(workflows.updatedAt)
      : [];

  const merged = new Map<string, typeof workflows.$inferSelect>();
  for (const row of [...owned, ...projectWorkflows]) {
    merged.set(row.id, row);
  }

  let rows = [...merged.values()];
  if (projectId) {
    rows = rows.filter((row) => row.projectId === projectId);
  }

  rows.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  return rows;
}

export async function canManageProject(user: IAuthUser, projectId: string): Promise<boolean> {
  if (user.role === 'admin') return true;
  const role = await getProjectMemberRole(projectId, user.id);
  return role === 'owner';
}

export async function canReadProject(user: IAuthUser, projectId: string): Promise<boolean> {
  if (user.role === 'admin') return true;
  const role = await getProjectMemberRole(projectId, user.id);
  return role !== null;
}

export async function canWriteProject(user: IAuthUser, projectId: string): Promise<boolean> {
  if (user.role === 'admin') return true;
  const role = await getProjectMemberRole(projectId, user.id);
  return role === 'owner' || role === 'editor';
}

async function ensureUserExists(user: IAuthUser): Promise<void> {
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.id, user.id));
  if (existing) return;

  await db.insert(users).values({
    id: user.id,
    keycloakSub: user.keycloakSub,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
  });
}

export async function ensureDefaultProject(user: IAuthUser) {
  await ensureUserExists(user);

  const [existing] = await db.select().from(projects).limit(1);
  if (existing) {
    const [membership] = await db
      .select()
      .from(projectMembers)
      .where(and(eq(projectMembers.projectId, existing.id), eq(projectMembers.userId, user.id)));

    if (!membership) {
      await db.insert(projectMembers).values({
        projectId: existing.id,
        userId: user.id,
        role: 'owner',
      });
    }

    await db
      .update(workflows)
      .set({ projectId: existing.id })
      .where(isNull(workflows.projectId));

    return existing;
  }

  const [project] = await db.insert(projects).values({ name: 'Default Project' }).returning();

  await db.insert(projectMembers).values({
    projectId: project.id,
    userId: user.id,
    role: 'owner',
  });

  await db
    .update(workflows)
    .set({ projectId: project.id })
    .where(isNull(workflows.projectId));

  return project;
}

export function canCreateProject(user: IAuthUser): boolean {
  if (!authConfig.enabled) return true;
  return user.role === 'admin' || user.role === 'editor';
}
