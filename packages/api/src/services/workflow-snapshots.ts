import { desc, eq } from 'drizzle-orm';
import type { IAuthUser, IWorkflow, IWorkflowSnapshot, IWorkflowSettings } from '@n8n-rebuild/shared';
import { db } from '../db/index.js';
import { workflowSnapshots, workflows } from '../db/schema.js';

const MAX_SNAPSHOTS_PER_WORKFLOW = 50;

function mapSnapshot(row: typeof workflowSnapshots.$inferSelect): IWorkflowSnapshot {
  return {
    id: row.id,
    workflowId: row.workflowId,
    name: row.name,
    nodes: row.nodes,
    connections: row.connections,
    settings: row.settings ?? {},
    createdBy: row.createdBy ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function createWorkflowSnapshot(
  workflow: typeof workflows.$inferSelect,
  user?: IAuthUser | null,
): Promise<IWorkflowSnapshot> {
  const [row] = await db
    .insert(workflowSnapshots)
    .values({
      workflowId: workflow.id,
      name: workflow.name,
      nodes: workflow.nodes,
      connections: workflow.connections,
      settings: workflow.settings ?? {},
      createdBy: user?.id ?? null,
    })
    .returning();

  const older = await db
    .select({ id: workflowSnapshots.id })
    .from(workflowSnapshots)
    .where(eq(workflowSnapshots.workflowId, workflow.id))
    .orderBy(desc(workflowSnapshots.createdAt))
    .offset(MAX_SNAPSHOTS_PER_WORKFLOW);

  if (older.length > 0) {
    for (const item of older) {
      await db.delete(workflowSnapshots).where(eq(workflowSnapshots.id, item.id));
    }
  }

  return mapSnapshot(row);
}

export async function listWorkflowSnapshots(workflowId: string): Promise<IWorkflowSnapshot[]> {
  const rows = await db
    .select()
    .from(workflowSnapshots)
    .where(eq(workflowSnapshots.workflowId, workflowId))
    .orderBy(desc(workflowSnapshots.createdAt))
    .limit(MAX_SNAPSHOTS_PER_WORKFLOW);

  return rows.map(mapSnapshot);
}

export async function getWorkflowSnapshot(
  workflowId: string,
  snapshotId: string,
): Promise<IWorkflowSnapshot | null> {
  const [row] = await db
    .select()
    .from(workflowSnapshots)
    .where(eq(workflowSnapshots.id, snapshotId));

  if (!row || row.workflowId !== workflowId) return null;
  return mapSnapshot(row);
}

export async function restoreWorkflowSnapshot(
  workflowId: string,
  snapshotId: string,
): Promise<IWorkflow | null> {
  const snapshot = await getWorkflowSnapshot(workflowId, snapshotId);
  if (!snapshot) return null;

  const [row] = await db
    .update(workflows)
    .set({
      name: snapshot.name,
      nodes: snapshot.nodes,
      connections: snapshot.connections,
      settings: snapshot.settings as IWorkflowSettings,
      updatedAt: new Date(),
    })
    .where(eq(workflows.id, workflowId))
    .returning();

  if (!row) return null;

  return {
    id: row.id,
    name: row.name,
    nodes: row.nodes,
    connections: row.connections,
    settings: row.settings ?? {},
    ownerId: row.ownerId ?? null,
    projectId: row.projectId ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
