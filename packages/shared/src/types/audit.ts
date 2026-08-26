export type AuditAction =
  | 'auth.login'
  | 'workflow.create'
  | 'workflow.update'
  | 'workflow.delete'
  | 'workflow.execute'
  | 'credential.create'
  | 'credential.update'
  | 'credential.delete'
  | 'credential.access'
  | 'project.create'
  | 'project.update'
  | 'project.delete';

export type AuditResourceType = 'workflow' | 'credential' | 'project' | 'execution' | 'user';

export interface IAuditEvent {
  id: string;
  userId: string | null;
  userDisplayName: string | null;
  action: AuditAction;
  resourceType: AuditResourceType;
  resourceId: string | null;
  resourceName: string | null;
  metadata: Record<string, unknown>;
  requestId: string | null;
  createdAt: string;
}
