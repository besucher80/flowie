import type { INodeExecutionData } from '@n8n-rebuild/shared';

export interface SuiteHttpMatch {
  method?: string;
  urlContains?: string;
  urlEquals?: string;
}

export interface SuiteHttpResponse {
  status: number;
  headers?: Record<string, string>;
  json?: unknown;
  text?: string;
  latencyMs?: number;
}

export interface SuiteIntercept {
  match: SuiteHttpMatch;
  response: SuiteHttpResponse;
}

export interface SuiteOutboundExpect {
  match: SuiteHttpMatch;
  bodyContains?: Record<string, unknown> | string;
  headersContain?: Record<string, string>;
}

export interface SuiteExpect {
  status: 'success' | 'error';
  /** Resolve by id, label, or type */
  node?: string;
  outputContains?: { json?: Record<string, unknown> };
  outbound?: SuiteOutboundExpect[];
  errorContains?: string;
}

export interface SuiteCase {
  id: string;
  trigger: {
    /** Resolve by id, label, or type */
    nodeId: string;
    itemsFile: string;
  };
  intercepts?: SuiteIntercept[];
  credentials?: Record<string, { type: string; data: Record<string, unknown> }>;
  expect: SuiteExpect;
}

export interface SuiteFile {
  workflow: string;
  cases: SuiteCase[];
}

export interface LoadedCase {
  id: string;
  triggerNodeId: string;
  triggerItems: INodeExecutionData[];
  intercepts: SuiteIntercept[];
  credentials: Record<string, { type: string; data: Record<string, unknown> }>;
  expect: SuiteExpect;
}

export interface CaseResult {
  id: string;
  passed: boolean;
  durationMs: number;
  errors: string[];
}
