import { and, eq } from 'drizzle-orm';
import type {
  AddProjectMemberInput,
  CreateProjectInput,
  IProject,
  IProjectMember,
  IProjectWithRole,
  UpdateProjectInput,
} from '@n8n-rebuild/shared';
import type { IAuthUser } from '@n8n-rebuild/shared';
import { db } from '../db/index.js';
import { projectMembers, projects, users } from '../db/schema.js';
import {
  canManageProject,
  canReadProject,
  canWriteProject,
  ensureDefaultProject,
  getProjectMemberRole,
  listAccessibleProjectIds,
} from './access.js';

function mapProjectRow(row: typeof projects.$inferSelect): IProject {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listProjectsForUser(user: IAuthUser): Promise<IProjectWithRole[]> {
  const accessible = await listAccessibleProjectIds(user);

  if (accessible === 'all') {
    const rows = await db.select().from(projects).orderBy(projects.name);
    return rows.map((row) => ({
      ...mapProjectRow(row),
      role: 'owner' as const,
    }));
  }

  if (accessible.length === 0) {
    return [];
  }

  const rows = await db
    .select({
      project: projects,
      role: projectMembers.role,
    })
    .from(projectMembers)
    .innerJoin(projects, eq(projectMembers.projectId, projects.id))
    .where(eq(projectMembers.userId, user.id))
    .orderBy(projects.name);

  return rows.map((row) => ({
    ...mapProjectRow(row.project),
    role: row.role,
  }));
}

export async function getProjectById(id: string): Promise<IProject | null> {
  const [row] = await db.select().from(projects).where(eq(projects.id, id));
  return row ? mapProjectRow(row) : null;
}

export async function createProject(
  input: CreateProjectInput,
  user: IAuthUser,
): Promise<IProjectWithRole> {
  const [row] = await db.insert(projects).values({ name: input.name.trim() }).returning();

  await db.insert(projectMembers).values({
    projectId: row.id,
    userId: user.id,
    role: 'owner',
  });

  return { ...mapProjectRow(row), role: 'owner' };
}

export async function updateProject(id: string, input: UpdateProjectInput): Promise<IProject | null> {
  const [row] = await db
    .update(projects)
    .set({
      ...(input.name !== undefined && { name: input.name.trim() }),
      updatedAt: new Date(),
    })
    .where(eq(projects.id, id))
    .returning();

  return row ? mapProjectRow(row) : null;
}

export async function deleteProject(id: string): Promise<boolean> {
  const result = await db.delete(projects).where(eq(projects.id, id)).returning({ id: projects.id });
  return result.length > 0;
}

export async function listProjectMembers(projectId: string): Promise<IProjectMember[]> {
  const rows = await db
    .select({
      projectId: projectMembers.projectId,
      userId: projectMembers.userId,
      role: projectMembers.role,
      displayName: users.displayName,
      email: users.email,
    })
    .from(projectMembers)
    .innerJoin(users, eq(projectMembers.userId, users.id))
    .where(eq(projectMembers.projectId, projectId));

  return rows.map((row) => ({
    projectId: row.projectId,
    userId: row.userId,
    role: row.role,
    displayName: row.displayName,
    email: row.email,
  }));
}

export async function addProjectMember(
  projectId: string,
  input: AddProjectMemberInput,
): Promise<IProjectMember | null> {
  const [user] = await db.select().from(users).where(eq(users.id, input.userId));
  if (!user) return null;

  const [existing] = await db
    .select()
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, input.userId)));

  if (existing) {
    const [updated] = await db
      .update(projectMembers)
      .set({ role: input.role })
      .where(eq(projectMembers.id, existing.id))
      .returning();

    return updated
      ? {
          projectId: updated.projectId,
          userId: updated.userId,
          role: updated.role,
          displayName: user.displayName,
          email: user.email,
        }
      : null;
  }

  const [created] = await db
    .insert(projectMembers)
    .values({
      projectId,
      userId: input.userId,
      role: input.role,
    })
    .returning();

  return {
    projectId: created.projectId,
    userId: created.userId,
    role: created.role,
    displayName: user.displayName,
    email: user.email,
  };
}

export async function removeProjectMember(projectId: string, userId: string): Promise<boolean> {
  const result = await db
    .delete(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)))
    .returning({ id: projectMembers.id });

  return result.length > 0;
}

export async function getProjectWithRoleForUser(
  user: IAuthUser,
  projectId: string,
): Promise<IProjectWithRole | null> {
  const project = await getProjectById(projectId);
  if (!project) return null;

  if (user.role === 'admin') {
    return { ...project, role: 'owner' };
  }

  const role = await getProjectMemberRole(projectId, user.id);
  if (!role) return null;

  return { ...project, role };
}

export {
  canManageProject,
  canReadProject,
  canWriteProject,
  ensureDefaultProject,
} from './access.js';
