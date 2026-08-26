import type { IAuthUser, UserRole } from '@n8n-rebuild/shared';

export function resolveRoleFromTokenRoles(roles: string[]): UserRole {
  if (roles.includes('admin')) return 'admin';
  if (roles.includes('editor')) return 'editor';
  return 'viewer';
}

export function canReadWorkflow(user: IAuthUser, ownerId: string | null): boolean {
  if (user.role === 'admin') return true;
  if (!ownerId) return false;
  return ownerId === user.id;
}

export function canWriteWorkflow(user: IAuthUser, ownerId: string | null): boolean {
  if (user.role === 'admin') return true;
  if (user.role === 'viewer') return false;
  if (!ownerId) return false;
  return ownerId === user.id;
}

export function canCreateWorkflow(user: IAuthUser): boolean {
  return user.role === 'admin' || user.role === 'editor';
}

export function canExecuteWorkflow(user: IAuthUser, ownerId: string | null): boolean {
  if (user.role === 'admin') return true;
  if (!ownerId) return false;
  return ownerId === user.id;
}

export function canReadCredential(user: IAuthUser, ownerId: string | null): boolean {
  if (user.role === 'admin') return true;
  if (!ownerId) return user.role === 'editor';
  return ownerId === user.id;
}

export function canWriteCredential(user: IAuthUser, ownerId: string | null): boolean {
  if (user.role === 'admin') return true;
  if (user.role === 'viewer') return false;
  if (!ownerId) return user.role === 'editor';
  return ownerId === user.id;
}

export function canCreateCredential(user: IAuthUser): boolean {
  return user.role === 'admin' || user.role === 'editor';
}
