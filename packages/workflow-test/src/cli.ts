#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import type { IWorkflowExecution } from '@n8n-rebuild/shared';
import { loadWorkflowFromPath } from './load.js';
import { writeRecordedSuite } from './record.js';
import { findRepoRoot } from './repo-root.js';
import { runSuite } from './run-suite.js';

async function listSuiteSlugs(repoRoot: string): Promise<string[]> {
  const base = path.join(repoRoot, 'tests', 'workflows');
  let entries: string[] = [];
  try {
    entries = await readdir(base);
  } catch {
    return [];
  }

  return entries
    .filter((entry) => existsSync(path.join(base, entry, 'suite.yaml')))
    .sort();
}

function parseArgs(argv: string[]): { command: string; flags: Record<string, string>; positionals: string[] } {
  const args = argv.filter((a) => a !== '--');
  const command = args[0] && !args[0].startsWith('-') && ['record', 'run'].includes(args[0])
    ? args[0]
    : 'run';
  const rest = command === 'run' && args[0] !== 'run' ? args : args.slice(1);
  const flags: Record<string, string> = {};
  const positionals: string[] = [];

  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i]!;
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = rest[i + 1];
      if (next && !next.startsWith('--')) {
        flags[key] = next;
        i += 1;
      } else {
        flags[key] = 'true';
      }
    } else {
      positionals.push(arg);
    }
  }

  return { command, flags, positionals };
}

async function runCommand(positionals: string[]): Promise<void> {
  const repoRoot = findRepoRoot();
  const slugs = positionals.length > 0 ? positionals : await listSuiteSlugs(repoRoot);
  if (slugs.length === 0) {
    console.error('No workflow test suites found under tests/workflows/');
    process.exit(1);
  }

  let failed = 0;
  for (const slug of slugs) {
    console.log(`\n▸ suite ${slug}`);
    const result = await runSuite({ slug, repoRoot });
    for (const caseResult of result.results) {
      const mark = caseResult.passed ? 'PASS' : 'FAIL';
      console.log(`  ${mark} ${caseResult.id} (${caseResult.durationMs}ms)`);
      for (const err of caseResult.errors) {
        console.log(`       ${err}`);
      }
    }
    console.log(`  JUnit → ${result.junitPath}`);
    if (!result.passed) failed += 1;
  }

  console.log('');
  if (failed > 0) {
    console.error(`${failed}/${slugs.length} suite(s) failed`);
    process.exit(1);
  }
  console.log(`${slugs.length} suite(s) passed`);
}

async function recordCommand(flags: Record<string, string>): Promise<void> {
  const repoRoot = findRepoRoot();
  const slug = flags.slug;
  const workflowRef = flags.workflow;
  const executionPath = flags.execution;
  const caseId = flags.case;

  if (!slug || !workflowRef || !executionPath) {
    console.error(
      'Usage: n8n-workflow-test record --slug <slug> --workflow <path> --execution <execution.json> [--case <id>] [--embed-workflow]',
    );
    process.exit(1);
  }

  const workflow = await loadWorkflowFromPath(repoRoot, workflowRef);
  const raw = await readFile(
    path.isAbsolute(executionPath) ? executionPath : path.join(repoRoot, executionPath),
    'utf8',
  );
  const execution = JSON.parse(raw) as IWorkflowExecution;

  const recorded = await writeRecordedSuite(repoRoot, {
    slug,
    workflowRef,
    workflow,
    execution,
    caseId,
    embedWorkflow: flags['embed-workflow'] === 'true',
  });

  console.log(`Recorded suite "${recorded.slug}"`);
  console.log(`  ${recorded.suitePath}`);
  console.log(`  ${recorded.caseFile}`);
  console.log(`  Review intercepts/expects, then: pnpm test:workflow ${recorded.slug}`);
}

async function main(): Promise<void> {
  const { command, flags, positionals } = parseArgs(process.argv.slice(2));
  if (command === 'record') {
    await recordCommand(flags);
    return;
  }
  await runCommand(positionals);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
