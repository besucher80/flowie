import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import type { IWorkflow, IWorkflowExecution } from '@n8n-rebuild/shared';
import { writeRecordedSuite, runSuite } from '@n8n-rebuild/workflow-test';

function resolveRepoRoot(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, '../../../../'),
    path.resolve(process.cwd()),
    path.resolve(process.cwd(), '../..'),
  ];
  for (const candidate of candidates) {
    if (existsSync(path.join(candidate, 'pnpm-workspace.yaml'))) return candidate;
  }
  return candidates[0]!;
}

export interface WorkflowTestSuiteSummary {
  slug: string;
  caseIds: string[];
  workflowRef: string;
  hasResult: boolean;
  result?: {
    tests: number;
    failures: number;
    path: string;
  };
}

function parseJUnitSummary(xml: string): { tests: number; failures: number } {
  const testsMatch = xml.match(/tests="(\d+)"/);
  const failuresMatch = xml.match(/failures="(\d+)"/);
  return {
    tests: testsMatch ? Number(testsMatch[1]) : 0,
    failures: failuresMatch ? Number(failuresMatch[1]) : 0,
  };
}

export async function listWorkflowTestSuites(): Promise<WorkflowTestSuiteSummary[]> {
  const repoRoot = resolveRepoRoot();
  const base = path.join(repoRoot, 'tests', 'workflows');
  let entries: string[] = [];
  try {
    entries = await readdir(base);
  } catch {
    return [];
  }

  const summaries: WorkflowTestSuiteSummary[] = [];
  for (const entry of entries.sort()) {
    const suitePath = path.join(base, entry, 'suite.yaml');
    if (!existsSync(suitePath)) continue;
    const raw = await readFile(suitePath, 'utf8');
    const parsed = parseYaml(raw) as {
      workflow?: string;
      cases?: Array<{ id?: string }>;
    };
    const resultPath = path.join(repoRoot, 'tests', 'results', `${entry}.xml`);
    let result: WorkflowTestSuiteSummary['result'];
    if (existsSync(resultPath)) {
      const xml = await readFile(resultPath, 'utf8');
      const summary = parseJUnitSummary(xml);
      result = { ...summary, path: `tests/results/${entry}.xml` };
    }
    summaries.push({
      slug: entry,
      caseIds: (parsed.cases ?? []).map((c) => c.id ?? '').filter(Boolean),
      workflowRef: parsed.workflow ?? '',
      hasResult: Boolean(result),
      result,
    });
  }
  return summaries;
}

export async function recordWorkflowTest(input: {
  slug: string;
  caseId?: string;
  workflow: IWorkflow;
  execution: IWorkflowExecution;
}): Promise<{ slug: string; suitePath: string; caseFile: string }> {
  const repoRoot = resolveRepoRoot();
  const slug = input.slug
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  if (!slug) throw new Error('Invalid suite slug');

  const recorded = await writeRecordedSuite(repoRoot, {
    slug,
    workflowRef: `tests/workflows/${slug}/workflow.json`,
    workflow: input.workflow,
    execution: input.execution,
    caseId: input.caseId,
    embedWorkflow: true,
  });

  return {
    slug: recorded.slug,
    suitePath: path.relative(repoRoot, recorded.suitePath),
    caseFile: path.relative(repoRoot, recorded.caseFile),
  };
}

export async function runWorkflowTestSuite(slug: string) {
  const repoRoot = resolveRepoRoot();
  return runSuite({ slug, repoRoot });
}
