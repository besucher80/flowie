import { jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type {
  AuditAction,
  AuditResourceType,
  CredentialType,
  IWorkflowConnection,
  IWorkflowNode,
  IWorkflowSettings,
  ProjectRole,
  UserRole,
} from '@n8n-rebuild/shared';

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  keycloakSub: text('keycloak_sub').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull(),
  role: text('role').$type<UserRole>().notNull().default('viewer'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const projects = pgTable('projects', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const projectMembers = pgTable('project_members', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id')
    .notNull()
    .references(() => projects.id, { onDelete: 'cascade' }),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  role: text('role').$type<ProjectRole>().notNull().default('viewer'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const credentials = pgTable('credentials', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  type: text('type').$type<CredentialType>().notNull(),
  encryptedData: text('encrypted_data'),
  vaultPath: text('vault_path'),
  ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const workflows = pgTable('workflows', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  nodes: jsonb('nodes').$type<IWorkflowNode[]>().notNull().default([]),
  connections: jsonb('connections').$type<IWorkflowConnection[]>().notNull().default([]),
  settings: jsonb('settings').$type<IWorkflowSettings>().notNull().default({}),
  ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'set null' }),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const executions = pgTable('executions', {
  id: uuid('id').primaryKey().defaultRandom(),
  workflowId: uuid('workflow_id')
    .notNull()
    .references(() => workflows.id, { onDelete: 'cascade' }),
  status: text('status').notNull(),
  results: jsonb('results').notNull().default([]),
  outbound: jsonb('outbound').$type<unknown[]>().default([]),
  error: text('error'),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
});

export const workflowSnapshots = pgTable('workflow_snapshots', {
  id: uuid('id').primaryKey().defaultRandom(),
  workflowId: uuid('workflow_id')
    .notNull()
    .references(() => workflows.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  nodes: jsonb('nodes').$type<IWorkflowNode[]>().notNull().default([]),
  connections: jsonb('connections').$type<IWorkflowConnection[]>().notNull().default([]),
  settings: jsonb('settings').$type<IWorkflowSettings>().notNull().default({}),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const auditEvents = pgTable('audit_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  userDisplayName: text('user_display_name'),
  action: text('action').$type<AuditAction>().notNull(),
  resourceType: text('resource_type').$type<AuditResourceType>().notNull(),
  resourceId: uuid('resource_id'),
  resourceName: text('resource_name'),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
  requestId: text('request_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
