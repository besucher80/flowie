import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { executeWorkflow } from '@n8n-rebuild/engine';
import type { ICredentialData, OutboundHttpCall } from '@n8n-rebuild/shared';
import { assertCase } from './assert.js';
import { createInterceptFn } from './intercept.js';
import { toJUnitXml } from './junit.js';
import { loadCases, loadSuiteFile, loadWorkflowFromPath } from './load.js';
import { findRepoRoot } from './repo-root.js';
import type { CaseResult } from './types.js';

export interface RunSuiteOptions {
  slug: string;
  repoRoot?: string;
  resultsDir?: string;
}

export interface RunSuiteResult {
  slug: string;
  passed: boolean;
  results: CaseResult[];
  junitPath: string;
}

export async function runSuite(options: RunSuiteOptions): Promise<RunSuiteResult> {
  const repoRoot = options.repoRoot ?? findRepoRoot();
  const suiteDir = path.join(repoRoot, 'tests', 'workflows', options.slug);
  const suitePath = path.join(suiteDir, 'suite.yaml');

  const suite = await loadSuiteFile(suitePath);
  const workflow = await loadWorkflowFromPath(repoRoot, suite.workflow);
  const cases = await loadCases(suiteDir, workflow, suite.cases);

  const results: CaseResult[] = [];

  for (const testCase of cases) {
    const started = Date.now();
    const outboundLog: OutboundHttpCall[] = [];
    const credentialFixtures = new Map<
      string,
      { type: string; data: Record<string, unknown> }
    >();
    for (const [id, cred] of Object.entries(testCase.credentials)) {
      credentialFixtures.set(id, cred);
    }

    try {
      const execution = await executeWorkflow(workflow, {
        triggerNodeId: testCase.triggerNodeId,
        triggerItems: testCase.triggerItems,
        httpIntercept: createInterceptFn(testCase.intercepts),
        httpStrict: true,
        outboundLog,
        getCredentials: async (credentialId) => {
          const found = credentialFixtures.get(credentialId);
          if (!found) {
            throw new Error(`Test credential not found: ${credentialId}`);
          }
          return { type: found.type, ...found.data } as ICredentialData;
        },
      });

      const errors = assertCase(workflow, execution, outboundLog, testCase.expect);
      results.push({
        id: testCase.id,
        passed: errors.length === 0,
        durationMs: Date.now() - started,
        errors,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      results.push({
        id: testCase.id,
        passed: false,
        durationMs: Date.now() - started,
        errors: [message],
      });
    }
  }

  const resultsDir = options.resultsDir ?? path.join(repoRoot, 'tests', 'results');
  await mkdir(resultsDir, { recursive: true });
  const junitPath = path.join(resultsDir, `${options.slug}.xml`);
  await writeFile(junitPath, toJUnitXml(options.slug, results), 'utf8');

  return {
    slug: options.slug,
    passed: results.every((r) => r.passed),
    results,
    junitPath,
  };
}
