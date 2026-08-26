import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { INodeExecutionData, IWorkflow } from '@n8n-rebuild/shared';
import type { LoadedCase, SuiteCase, SuiteFile } from './types.js';
import { resolveNodeRef } from './utils.js';

interface TemplateOrWorkflowFile {
  id?: string;
  name?: string;
  workflow?: {
    name?: string;
    nodes?: IWorkflow['nodes'];
    connections?: IWorkflow['connections'];
    settings?: IWorkflow['settings'];
  };
  nodes?: IWorkflow['nodes'];
  connections?: IWorkflow['connections'];
  settings?: IWorkflow['settings'];
}

export async function loadSuiteFile(suitePath: string): Promise<SuiteFile> {
  const raw = await readFile(suitePath, 'utf8');
  const parsed = parseYaml(raw) as SuiteFile;
  if (!parsed?.workflow || !Array.isArray(parsed.cases) || parsed.cases.length === 0) {
    throw new Error(`Invalid suite at ${suitePath}: need workflow + cases[]`);
  }
  return parsed;
}

export async function loadWorkflowFromPath(
  repoRoot: string,
  workflowRef: string,
): Promise<IWorkflow> {
  const filePath = path.isAbsolute(workflowRef)
    ? workflowRef
    : path.join(repoRoot, workflowRef);
  const raw = await readFile(filePath, 'utf8');
  const parsed = JSON.parse(raw) as TemplateOrWorkflowFile;

  if (parsed.workflow?.nodes) {
    return {
      id: parsed.id ?? path.basename(filePath, path.extname(filePath)),
      name: parsed.workflow.name ?? parsed.name ?? 'workflow',
      nodes: parsed.workflow.nodes,
      connections: parsed.workflow.connections ?? [],
      settings: parsed.workflow.settings ?? {},
    };
  }

  if (parsed.nodes) {
    return {
      id: parsed.id ?? path.basename(filePath, path.extname(filePath)),
      name: parsed.name ?? 'workflow',
      nodes: parsed.nodes,
      connections: parsed.connections ?? [],
      settings: parsed.settings ?? {},
    };
  }

  throw new Error(`Could not parse workflow from ${filePath}`);
}

async function loadTriggerItems(suiteDir: string, itemsFile: string): Promise<INodeExecutionData[]> {
  const filePath = path.isAbsolute(itemsFile) ? itemsFile : path.join(suiteDir, itemsFile);
  const raw = await readFile(filePath, 'utf8');
  const parsed = JSON.parse(raw) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error(`Trigger items file must be an array: ${filePath}`);
  }
  return parsed as INodeExecutionData[];
}

export async function loadCases(
  suiteDir: string,
  workflow: IWorkflow,
  cases: SuiteCase[],
): Promise<LoadedCase[]> {
  const loaded: LoadedCase[] = [];
  for (const c of cases) {
    if (!c.id || !c.trigger?.nodeId || !c.trigger?.itemsFile || !c.expect?.status) {
      throw new Error(`Invalid case in suite (need id, trigger.nodeId, trigger.itemsFile, expect.status)`);
    }
    const triggerNode = resolveNodeRef(workflow, c.trigger.nodeId);
    loaded.push({
      id: c.id,
      triggerNodeId: triggerNode.id,
      triggerItems: await loadTriggerItems(suiteDir, c.trigger.itemsFile),
      intercepts: c.intercepts ?? [],
      credentials: c.credentials ?? {},
      expect: c.expect,
    });
  }
  return loaded;
}
