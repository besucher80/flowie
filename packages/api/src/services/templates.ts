import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getNodeType } from '@n8n-rebuild/nodes';
import { createWorkflowSchema } from '@n8n-rebuild/shared';
import type { CreateWorkflowInput } from '@n8n-rebuild/shared';

export interface WorkflowTemplateMeta {
  id: string;
  name: string;
  description: string;
  category: string;
  credentials: string[];
}

export interface WorkflowTemplate extends WorkflowTemplateMeta {
  workflow: CreateWorkflowInput;
}

interface TemplateFile {
  id: string;
  name: string;
  description?: string;
  category?: string;
  credentials?: string[];
  workflow: CreateWorkflowInput;
}

function resolveTemplatesDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, '../../../../templates'),
    path.resolve(process.cwd(), 'templates'),
    path.resolve(process.cwd(), '../../templates'),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }

  return candidates[0]!;
}

async function loadTemplateFile(filePath: string): Promise<WorkflowTemplate | null> {
  const raw = await readFile(filePath, 'utf8');
  const parsed = JSON.parse(raw) as TemplateFile;

  if (!parsed.id || !parsed.name || !parsed.workflow) {
    return null;
  }

  const workflowParsed = createWorkflowSchema.safeParse({
    name: parsed.workflow.name ?? parsed.name,
    nodes: parsed.workflow.nodes ?? [],
    connections: parsed.workflow.connections ?? [],
    settings: parsed.workflow.settings ?? {},
  });

  if (!workflowParsed.success) {
    console.warn(`Invalid template ${filePath}:`, workflowParsed.error.flatten());
    return null;
  }

  return {
    id: parsed.id,
    name: parsed.name,
    description: parsed.description ?? '',
    category: parsed.category ?? 'general',
    credentials: parsed.credentials ?? [],
    workflow: workflowParsed.data,
  };
}

export async function listTemplates(): Promise<WorkflowTemplateMeta[]> {
  const dir = resolveTemplatesDir();
  let entries: string[] = [];

  try {
    entries = await readdir(dir);
  } catch (error) {
    console.warn(`Templates directory not found: ${dir}`, error);
    return [];
  }

  const templates: WorkflowTemplateMeta[] = [];

  for (const entry of entries) {
    if (!entry.endsWith('.json')) continue;
    const template = await loadTemplateFile(path.join(dir, entry));
    if (!template) continue;
    templates.push({
      id: template.id,
      name: template.name,
      description: template.description,
      category: template.category,
      credentials: template.credentials,
    });
  }

  return templates.sort((a, b) => a.name.localeCompare(b.name));
}

export async function getTemplateById(id: string): Promise<WorkflowTemplate | null> {
  const dir = resolveTemplatesDir();
  const filePath = path.join(dir, `${id}.json`);

  try {
    return await loadTemplateFile(filePath);
  } catch {
    // Fallback: scan by id field (filename may differ)
    try {
      const entries = await readdir(dir);
      for (const entry of entries) {
        if (!entry.endsWith('.json')) continue;
        const template = await loadTemplateFile(path.join(dir, entry));
        if (template?.id === id) return template;
      }
    } catch {
      return null;
    }
    return null;
  }
}

/** Fresh UUIDs so multiple imports of the same template don't collide conceptually */
export function materializeTemplateWorkflow(
  template: WorkflowTemplate,
  options?: { name?: string; projectId?: string | null },
): CreateWorkflowInput {
  const idMap = new Map<string, string>();

  for (const node of template.workflow.nodes) {
    idMap.set(node.id, crypto.randomUUID());
  }

  const nodes = template.workflow.nodes.map((node) => {
    const nodeType = getNodeType(node.type);
    const defaults: Record<string, unknown> = {};
    for (const prop of nodeType?.description.properties ?? []) {
      if (prop.default !== undefined) defaults[prop.name] = prop.default;
    }

    return {
      ...node,
      id: idMap.get(node.id)!,
      data: {
        ...node.data,
        // Node defaults first, template values override (empty {} still gets defaults)
        parameters: { ...defaults, ...node.data.parameters },
        ...(node.data.settings ? { settings: { ...node.data.settings } } : {}),
      },
    };
  });

  const connections = template.workflow.connections.map((connection) => ({
    ...connection,
    id: crypto.randomUUID(),
    source: idMap.get(connection.source) ?? connection.source,
    target: idMap.get(connection.target) ?? connection.target,
  }));

  return {
    name: options?.name?.trim() || template.workflow.name || template.name,
    nodes,
    connections,
    settings: { ...(template.workflow.settings ?? {}) },
    projectId: options?.projectId ?? null,
  };
}
