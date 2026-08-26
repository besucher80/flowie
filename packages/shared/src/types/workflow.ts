import type { INodeSettings } from './settings.js';

import type { IBinaryKeyData } from './binary.js';

export interface IWorkflowNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: {
    label: string;
    parameters: Record<string, unknown>;
    settings?: INodeSettings;
  };
}

export interface IWorkflowConnection {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
}

import type { IWorkflowSettings } from './settings.js';

export interface IWorkflow {
  id: string;
  name: string;
  nodes: IWorkflowNode[];
  connections: IWorkflowConnection[];
  settings?: IWorkflowSettings;
  ownerId?: string | null;
  projectId?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface IWorkflowSnapshot {
  id: string;
  workflowId: string;
  name: string;
  nodes: IWorkflowNode[];
  connections: IWorkflowConnection[];
  settings: IWorkflowSettings;
  createdBy: string | null;
  createdAt: string;
}

export interface INodeExecutionData {
  json: Record<string, unknown>;
  binary?: IBinaryKeyData;
}

export type ExecutionStatus = 'running' | 'success' | 'error';

export interface INodeExecutionResult {
  nodeId: string;
  nodeType: string;
  status: ExecutionStatus;
  input: INodeExecutionData[];
  output: INodeExecutionData[];
  error?: string;
  attempts?: number;
  startedAt: string;
  finishedAt: string;
}

export interface IWorkflowExecution {
  id: string;
  workflowId: string;
  status: ExecutionStatus;
  results: INodeExecutionResult[];
  startedAt: string;
  finishedAt?: string;
  error?: string;
  errorWorkflowExecutionId?: string;
  /** Outbound HTTP calls recorded during execution (Phase 9) */
  outbound?: OutboundHttpCall[];
  /** True when execution ran with dryRun (HTTP mocked) */
  dryRun?: boolean;
}

import type { ICredentialData } from './credentials.js';
import type { HttpInterceptFn, OutboundHttpCall } from '../http/client.js';

export interface IWorkflowExecuteOptions {
  triggerNodeId?: string;
  triggerItems?: INodeExecutionData[];
  getCredentials?: (credentialId: string) => Promise<ICredentialData>;
  executeSubWorkflow?: (
    workflowId: string,
    items: INodeExecutionData[],
  ) => Promise<INodeExecutionData[]>;
  wait?: (ms: number) => Promise<void>;
  /** Serializable token; worker binds sendWebhookResponse from in-memory channel */
  webhookResponseToken?: string;
  sendWebhookResponse?: (response: {
    statusCode: number;
    body: unknown;
    headers?: Record<string, string>;
  }) => void;
  /** Optional HTTP intercept for workflow tests (Phase 9) */
  httpIntercept?: HttpInterceptFn;
  /** Fail on unmatched HTTP instead of calling the network */
  httpStrict?: boolean;
  /** Filled with outbound HTTP calls (redacted headers) during execution */
  outboundLog?: OutboundHttpCall[];
  /** Mock all outbound HTTP (no network). Overrides live calls; tests can still set httpIntercept. */
  dryRun?: boolean;
}
