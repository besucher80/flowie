import { z } from 'zod';

export const nodeSettingsSchema = z.object({
  retryOnFail: z.boolean().optional(),
  maxRetries: z.number().int().min(0).max(10).optional(),
  waitBetweenRetriesMs: z.number().int().min(0).max(60_000).optional(),
  continueOnFail: z.boolean().optional(),
});

export const workflowSettingsSchema = z.object({
  errorWorkflowId: z.string().uuid().nullable().optional(),
});

export const workflowNodeSchema = z.object({
  id: z.string(),
  type: z.string(),
  position: z.object({ x: z.number(), y: z.number() }),
  data: z.object({
    label: z.string(),
    parameters: z.record(z.unknown()).default({}),
    settings: nodeSettingsSchema.optional(),
  }),
});

export const workflowConnectionSchema = z.object({
  id: z.string(),
  source: z.string(),
  target: z.string(),
  sourceHandle: z.string().nullish(),
  targetHandle: z.string().nullish(),
});

export const createWorkflowSchema = z.object({
  name: z.string().min(1).max(255),
  nodes: z.array(workflowNodeSchema).default([]),
  connections: z.array(workflowConnectionSchema).default([]),
  settings: workflowSettingsSchema.optional(),
  projectId: z.string().uuid().nullable().optional(),
});

export const updateWorkflowSchema = createWorkflowSchema.partial();

export type CreateWorkflowInput = z.infer<typeof createWorkflowSchema>;
export type UpdateWorkflowInput = z.infer<typeof updateWorkflowSchema>;
