export interface NodeSettings {
  retryOnFail?: boolean;
  maxRetries?: number;
  waitBetweenRetriesMs?: number;
  continueOnFail?: boolean;
}

export interface WorkflowSettings {
  errorWorkflowId?: string | null;
}

export interface WorkflowNodeData {
  label: string;
  parameters: Record<string, unknown>;
  settings?: NodeSettings;
}

export interface WorkflowNodeDto {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: WorkflowNodeData;
}

export interface WorkflowConnectionDto {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
}

export interface WorkflowDto {
  id: string;
  name: string;
  nodes: WorkflowNodeDto[];
  connections: WorkflowConnectionDto[];
  settings?: WorkflowSettings;
  ownerId?: string | null;
  projectId?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export type ProjectRole = 'owner' | 'editor' | 'viewer';

export interface ProjectDto {
  id: string;
  name: string;
  role: ProjectRole;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectMemberDto {
  projectId: string;
  userId: string;
  role: ProjectRole;
  displayName?: string;
  email?: string;
}

export interface WorkflowSnapshotDto {
  id: string;
  workflowId: string;
  name: string;
  nodes: WorkflowNodeDto[];
  connections: WorkflowConnectionDto[];
  settings: WorkflowSettings;
  createdBy: string | null;
  createdAt: string;
}

export interface NodeTypeDescription {
  displayName: string;
  name: string;
  group: string[];
  description: string;
  properties: Array<{
    displayName: string;
    name: string;
    type: string;
    default?: unknown;
    description?: string;
    credentialTypes?: CredentialType[];
  }>;
}

export interface NodeExecutionResult {
  nodeId: string;
  nodeType: string;
  status: string;
  input: Array<{ json: Record<string, unknown>; binary?: Record<string, BinaryData> }>;
  output: Array<{ json: Record<string, unknown>; binary?: Record<string, BinaryData> }>;
  error?: string;
  attempts?: number;
}

export interface BinaryData {
  data: string;
  mimeType?: string;
  fileName?: string;
  fileExtension?: string;
  fileSize?: number;
  storage?: 'inline' | 's3';
  storageKey?: string;
}

export interface WorkflowExecution {
  id: string;
  workflowId: string;
  status: string;
  results: NodeExecutionResult[];
  outbound?: Array<{
    method: string;
    url: string;
    headers: Record<string, string>;
    body?: string;
  }>;
  dryRun?: boolean;
  error?: string;
  errorWorkflowExecutionId?: string;
  startedAt: string;
  finishedAt?: string;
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

export interface WorkflowTestRecordResult {
  slug: string;
  suitePath: string;
  caseFile: string;
}

export interface WorkflowTemplateMeta {
  id: string;
  name: string;
  description: string;
  category: string;
  credentials: string[];
}

export interface WorkflowTemplate extends WorkflowTemplateMeta {
  workflow: {
    name: string;
    nodes: WorkflowNodeDto[];
    connections: WorkflowConnectionDto[];
    settings?: WorkflowSettings;
  };
}

export type CredentialType =
  | 'httpHeaderAuth'
  | 'httpBasicAuth'
  | 'apiKey'
  | 'smtp'
  | 'telegramApi'
  | 'githubApi'
  | 'slackApi'
  | 'openWeatherApi'
  | 'postgres'
  | 'mysql'
  | 'redis';

export interface CredentialDto {
  id: string;
  name: string;
  type: CredentialType;
  ownerId: string | null;
  vaultPath: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CredentialsConfigDto {
  provider: 'local' | 'vault';
  vaultConfigured: boolean;
  storage: 'local' | 'vault';
}

export interface CreateCredentialPayload {
  name: string;
  type: CredentialType;
  data: Record<string, unknown>;
}
