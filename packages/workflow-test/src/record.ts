import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parse as parseYaml, stringify } from 'yaml';
import type {
  INodeExecutionData,
  IWorkflow,
  IWorkflowExecution,
  OutboundHttpCall,
} from '@n8n-rebuild/shared';
import type { SuiteCase, SuiteFile, SuiteIntercept, SuiteOutboundExpect } from './types.js';
import { parseBodyJson } from './utils.js';

export interface RecordOptions {
  slug: string;
  /** Relative path written into suite.yaml (e.g. templates/foo.json or tests/workflows/x/workflow.json) */
  workflowRef: string;
  workflow: IWorkflow;
  execution: IWorkflowExecution;
  caseId?: string;
  /** When set, also write a local workflow.json snapshot next to the suite */
  embedWorkflow?: boolean;
  /** Replace suite.yaml instead of appending the case (default: merge/append) */
  replace?: boolean;
}

export interface RecordedSuite {
  slug: string;
  suiteDir: string;
  suitePath: string;
  caseFile: string;
  suite: SuiteFile;
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 64) || 'case'
  );
}

function urlMatchFragment(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname;
  } catch {
    return url.slice(0, 48);
  }
}

function bodySnippet(body?: string): Record<string, unknown> | string | undefined {
  const parsed = parseBodyJson(body);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const obj = parsed as Record<string, unknown>;
    const pick: Record<string, unknown> = {};
    for (const key of ['text', 'content', 'message', 'body', 'ok']) {
      if (typeof obj[key] === 'string' || typeof obj[key] === 'boolean') {
        const value = obj[key];
        pick[key] =
          typeof value === 'string' && value.length > 48 ? value.slice(0, 48) : value;
      }
    }
    if (Object.keys(pick).length > 0) return pick;
  }
  if (typeof body === 'string' && body.length > 0) {
    return body.slice(0, 48);
  }
  return undefined;
}

export function buildInterceptsFromOutbound(outbound: OutboundHttpCall[]): SuiteIntercept[] {
  const seen = new Set<string>();
  const intercepts: SuiteIntercept[] = [];

  for (const call of outbound) {
    const fragment = urlMatchFragment(call.url);
    const key = `${call.method}:${fragment}`;
    if (seen.has(key)) continue;
    seen.add(key);
    intercepts.push({
      match: { method: call.method, urlContains: fragment },
      response: { status: 200, json: { ok: true } },
    });
  }

  return intercepts;
}

export function buildOutboundExpects(outbound: OutboundHttpCall[]): SuiteOutboundExpect[] {
  const seen = new Set<string>();
  const expects: SuiteOutboundExpect[] = [];

  for (const call of outbound) {
    const fragment = urlMatchFragment(call.url);
    const key = `${call.method}:${fragment}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const contains = bodySnippet(call.body);
    expects.push({
      match: { method: call.method, urlContains: fragment },
      ...(contains !== undefined ? { bodyContains: contains } : {}),
    });
  }

  return expects;
}

export function extractTriggerFromExecution(
  workflow: IWorkflow,
  execution: IWorkflowExecution,
): { nodeId: string; items: INodeExecutionData[] } {
  const triggerTypes = new Set(
    workflow.nodes.filter((n) => /trigger/i.test(n.type)).map((n) => n.id),
  );

  const triggerResult =
    execution.results.find((r) => triggerTypes.has(r.nodeId)) ?? execution.results[0];

  if (!triggerResult) {
    throw new Error('Execution has no node results to derive a trigger from');
  }

  const items =
    triggerResult.input.length > 0
      ? triggerResult.input
      : triggerResult.output.length > 0
        ? triggerResult.output
        : [{ json: {} }];

  return { nodeId: triggerResult.nodeId, items };
}

export function buildSuiteSkeleton(options: {
  workflowRef: string;
  workflow: IWorkflow;
  execution: IWorkflowExecution;
  caseId?: string;
}): { suite: SuiteFile; caseId: string; items: INodeExecutionData[] } {
  const caseId = options.caseId ?? slugify(`from-${options.execution.id.slice(0, 8)}`);
  const trigger = extractTriggerFromExecution(options.workflow, options.execution);
  const outbound = options.execution.outbound ?? [];
  const intercepts = buildInterceptsFromOutbound(outbound);
  const outboundExpects = buildOutboundExpects(outbound);

  const nodeRef =
    options.workflow.nodes.find((n) => n.id === trigger.nodeId)?.type ?? trigger.nodeId;

  const testCase: SuiteCase = {
    id: caseId,
    trigger: {
      nodeId: nodeRef,
      itemsFile: `cases/${caseId}.json`,
    },
    intercepts,
    expect: {
      status: options.execution.status === 'error' ? 'error' : 'success',
      ...(options.execution.status === 'error' && options.execution.error
        ? { errorContains: options.execution.error.slice(0, 80) }
        : {}),
      ...(outboundExpects.length > 0 ? { outbound: outboundExpects } : {}),
    },
  };

  if (options.execution.status === 'success') {
    const lastHttp = [...options.execution.results]
      .reverse()
      .find(
        (r) =>
          r.status === 'success' &&
          (r.nodeType.includes('Webhook') ||
            r.nodeType === 'httpRequest' ||
            r.nodeType === 'slackWebhook' ||
            r.nodeType === 'discordWebhook'),
      );
    if (lastHttp?.output[0]?.json) {
      const sample = lastHttp.output[0].json;
      const pick: Record<string, unknown> = {};
      for (const key of ['ok', 'slackOk', 'discordOk', 'statusCode', 'dryRun']) {
        if (key in sample) pick[key] = sample[key];
      }
      if (Object.keys(pick).length > 0) {
        testCase.expect.node = lastHttp.nodeType;
        testCase.expect.outputContains = { json: pick };
      }
    }
  }

  return {
    suite: {
      workflow: options.workflowRef,
      cases: [testCase],
    },
    caseId,
    items: trigger.items,
  };
}

export async function writeRecordedSuite(
  repoRoot: string,
  options: RecordOptions,
): Promise<RecordedSuite> {
  const suiteDir = path.join(repoRoot, 'tests', 'workflows', options.slug);
  const casesDir = path.join(suiteDir, 'cases');
  await mkdir(casesDir, { recursive: true });

  let workflowRef = options.workflowRef;
  if (options.embedWorkflow) {
    workflowRef = `tests/workflows/${options.slug}/workflow.json`;
    await writeFile(
      path.join(suiteDir, 'workflow.json'),
      `${JSON.stringify(
        {
          id: options.workflow.id,
          name: options.workflow.name,
          nodes: options.workflow.nodes,
          connections: options.workflow.connections,
          settings: options.workflow.settings ?? {},
        },
        null,
        2,
      )}\n`,
      'utf8',
    );
  }

  const built = buildSuiteSkeleton({
    workflowRef,
    workflow: options.workflow,
    execution: options.execution,
    caseId: options.caseId,
  });

  const caseFile = path.join(casesDir, `${built.caseId}.json`);
  await writeFile(caseFile, `${JSON.stringify(built.items, null, 2)}\n`, 'utf8');

  const suitePath = path.join(suiteDir, 'suite.yaml');
  let suite = built.suite;

  if (!options.replace && existsSync(suitePath)) {
    try {
      const existing = parseYaml(await readFile(suitePath, 'utf8')) as SuiteFile;
      if (existing?.workflow && Array.isArray(existing.cases)) {
        const withoutDup = existing.cases.filter((c) => c.id !== built.caseId);
        suite = {
          workflow: existing.workflow || workflowRef,
          cases: [...withoutDup, ...built.suite.cases],
        };
      }
    } catch {
      // overwrite with fresh skeleton
    }
  }

  const yamlBody = stringify(suite, { lineWidth: 120 });
  const header = `# Generated/updated by n8n-rebuild workflow-test record — edit by hand as needed.\n`;
  await writeFile(suitePath, header + yamlBody, 'utf8');

  return {
    slug: options.slug,
    suiteDir,
    suitePath,
    caseFile,
    suite,
  };
}
