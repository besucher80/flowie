import { eq } from 'drizzle-orm';
import type { IAuthUser, UserRole } from '@n8n-rebuild/shared';
import type { JWTPayload } from 'jose';
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import { resolveRoleFromTokenRoles } from './rbac.js';
import { getTokenRoles } from './jwt.js';

const DEV_USER: IAuthUser = {
  id: '00000000-0000-0000-0000-000000000001',
  keycloakSub: 'dev-user',
  email: 'dev@local',
  displayName: 'Dev User',
  role: 'admin',
};

export function getDevUser(): IAuthUser {
  return DEV_USER;
}

function getDisplayName(payload: JWTPayload): string {
  if (typeof payload.preferred_username === 'string' && payload.preferred_username) {
    return payload.preferred_username;
  }
  if (typeof payload.name === 'string' && payload.name) {
    return payload.name;
  }
  if (typeof payload.email === 'string' && payload.email) {
    return payload.email;
  }
  return 'User';
}

export async function upsertUserFromToken(payload: JWTPayload): Promise<IAuthUser> {
  const keycloakSub = String(payload.sub);
  const email = typeof payload.email === 'string' ? payload.email : `${keycloakSub}@local`;
  const displayName = getDisplayName(payload);
  const role = resolveRoleFromTokenRoles(getTokenRoles(payload));

  const [existing] = await db.select().from(users).where(eq(users.keycloakSub, keycloakSub));

  if (existing) {
    const [updated] = await db
      .update(users)
      .set({
        email,
        displayName,
        role,
        updatedAt: new Date(),
      })
      .where(eq(users.id, existing.id))
      .returning();

    return mapUserRow(updated);
  }

  const [created] = await db
    .insert(users)
    .values({
      keycloakSub,
      email,
      displayName,
      role,
    })
    .returning();

  return mapUserRow(created);
}

function mapUserRow(row: typeof users.$inferSelect): IAuthUser {
  return {
    id: row.id,
    keycloakSub: row.keycloakSub,
    email: row.email,
    displayName: row.displayName,
    role: row.role as UserRole,
  };
}
