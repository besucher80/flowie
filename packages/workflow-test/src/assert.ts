import type {
  IWorkflow,
  IWorkflowExecution,
  OutboundHttpCall,
} from '@n8n-rebuild/shared';
import type { SuiteExpect, SuiteOutboundExpect } from './types.js';
import { matchesHttp } from './intercept.js';
import { deepContains, parseBodyJson, resolveNodeRef } from './utils.js';

export function assertCase(
  workflow: IWorkflow,
  execution: IWorkflowExecution,
  outbound: OutboundHttpCall[],
  expect: SuiteExpect,
): string[] {
  const errors: string[] = [];

  if (execution.status !== expect.status) {
    errors.push(
      `Expected status "${expect.status}" but got "${execution.status}"` +
        (execution.error ? ` (${execution.error})` : ''),
    );
  }

  if (expect.errorContains) {
    const msg = execution.error ?? '';
    if (!msg.includes(expect.errorContains)) {
      errors.push(
        `Expected error to contain "${expect.errorContains}", got: ${msg || '(none)'}`,
      );
    }
  }

  if (expect.node || expect.outputContains) {
    if (!expect.node) {
      errors.push('expect.node is required when using outputContains');
    } else {
      const node = resolveNodeRef(workflow, expect.node);
      const result = execution.results.find((r) => r.nodeId === node.id);
      if (!result) {
        errors.push(`No execution result for node "${expect.node}" (${node.id})`);
      } else if (expect.outputContains?.json) {
        const items = result.output ?? [];
        const ok = items.some((item) => deepContains(item.json, expect.outputContains!.json));
        if (!ok) {
          errors.push(
            `Node "${expect.node}" output did not contain ${JSON.stringify(expect.outputContains.json)}. Got: ${JSON.stringify(items.map((i) => i.json))}`,
          );
        }
      }
    }
  }

  if (expect.outbound) {
    for (const [index, rule] of expect.outbound.entries()) {
      const err = assertOutbound(outbound, rule, index);
      if (err) errors.push(err);
    }
  }

  return errors;
}

function assertOutbound(
  outbound: OutboundHttpCall[],
  rule: SuiteOutboundExpect,
  index: number,
): string | null {
  const candidates = outbound.filter((call) => matchesHttp(call, rule.match));
  if (candidates.length === 0) {
    return `outbound[${index}]: no call matched ${JSON.stringify(rule.match)}. Seen: ${JSON.stringify(
      outbound.map((c) => ({ method: c.method, url: c.url })),
    )}`;
  }

  for (const call of candidates) {
    if (rule.headersContain) {
      const ok = Object.entries(rule.headersContain).every(
        ([k, v]) => call.headers[k] === v || call.headers[k.toLowerCase()] === v,
      );
      if (!ok) continue;
    }

    if (rule.bodyContains !== undefined) {
      if (typeof rule.bodyContains === 'string') {
        if (!(call.body ?? '').includes(rule.bodyContains)) continue;
      } else {
        const parsed = parseBodyJson(call.body);
        if (!deepContains(parsed, rule.bodyContains)) continue;
      }
    }

    return null;
  }

  return `outbound[${index}]: matched URL/method but body/headers assertion failed for ${JSON.stringify(rule)}`;
}
