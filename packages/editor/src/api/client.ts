const BASE = '/api';

import { useAuthStore } from '../stores/auth';
import type {
  CreateCredentialPayload,
  CredentialDto,
  CredentialsConfigDto,
  NodeTypeDescription,
  ProjectDto,
  ProjectMemberDto,
  ProjectRole,
  WorkflowDto,
  WorkflowExecution,
  WorkflowSnapshotDto,
  WorkflowTemplate,
  WorkflowTemplateMeta,
  WorkflowTestRecordResult,
  WorkflowTestSuiteSummary,
} from '../types';

function formatErrorBody(body: unknown, status: number): string {
  if (status === 401) {
    return 'Authentication required — please sign in again.';
  }

  if (status === 403) {
    if (body && typeof body === 'object' && typeof (body as Record<string, unknown>).error === 'string') {
      return (body as Record<string, string>).error;
    }
    return 'Forbidden — you do not have permission for this action.';
  }

  if (status === 502 || status === 503 || status === 504) {
    return `API unavailable (${status}) — is the server running? Start with: pnpm dev`;
  }

  if (!body || typeof body !== 'object') {
    return `Request failed (${status})`;
  }

  const record = body as Record<string, unknown>;

  if (typeof record.error === 'string') {
    return record.error;
  }

  if (record.error && typeof record.error === 'object') {
    const flattened = record.error as Record<string, unknown>;
    const fieldErrors = flattened.fieldErrors as Record<string, string[] | undefined> | undefined;
    if (fieldErrors) {
      const messages = Object.entries(fieldErrors)
        .flatMap(([field, errors]) => (errors ?? []).map((message) => `${field}: ${message}`));
      if (messages.length > 0) {
        return messages.join('; ');
      }
    }
    const formErrors = flattened.formErrors as string[] | undefined;
    if (formErrors?.length) {
      return formErrors.join('; ');
    }
    return JSON.stringify(record.error);
  }

  if (record.message && typeof record.message === 'string') {
    return record.message;
  }

  return `Request failed (${status})`;
}

function toRequestError(error: unknown): Error {
  if (error instanceof Error) {
    if (error.name === 'AbortError') {
      return new Error(
        'API request timed out. Is the server running? Start it with: pnpm dev (port 3000)',
      );
    }

    const message = error.message.toLowerCase();
    if (
      message === 'failed to fetch' ||
      message.includes('networkerror') ||
      message.includes('load failed') ||
      message.includes('network request failed')
    ) {
      return new Error(
        'Cannot reach the API at /api. Start Docker (postgres, redis) and the dev server: docker compose up -d && pnpm dev',
      );
    }

    return error;
  }

  return new Error(String(error));
}

async function authHeaders(): Promise<HeadersInit> {
  const authStore = useAuthStore();
  const headers: Record<string, string> = {};

  if (authStore.config?.enabled) {
    const token = await authStore.ensureFreshToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  return headers;
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const headers = new Headers(options?.headers);
    const auth = await authHeaders();
    for (const [key, value] of Object.entries(auth)) {
      if (!headers.has(key)) headers.set(key, value);
    }

    const hasBody = options?.body !== undefined && options.body !== null && options.body !== '';

    if (hasBody && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const response = await fetch(`${BASE}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });

    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(formatErrorBody(body, response.status));
    }

    if (response.status === 204) return undefined as T;
    return response.json() as Promise<T>;
  } catch (e) {
    throw toRequestError(e);
  } finally {
    clearTimeout(timeout);
  }
}

export const api = {
  getNodes: () => request<NodeTypeDescription[]>('/nodes'),
  getWorkflows: (projectId?: string | null) =>
    request<WorkflowDto[]>(
      projectId ? `/workflows?projectId=${encodeURIComponent(projectId)}` : '/workflows',
    ),
  getWorkflow: (id: string) => request<WorkflowDto>(`/workflows/${id}`),
  createWorkflow: (data: {
    name: string;
    nodes?: unknown[];
    connections?: unknown[];
    projectId?: string | null;
  }) =>
    request<WorkflowDto>('/workflows', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateWorkflow: (id: string, data: Record<string, unknown>) =>
    request<WorkflowDto>(`/workflows/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteWorkflow: (id: string) =>
    request<void>(`/workflows/${id}`, { method: 'DELETE' }),
  executeWorkflow: (id: string, options?: { dryRun?: boolean }) =>
    request<WorkflowExecution>(`/workflows/${id}/execute`, {
      method: 'POST',
      body: JSON.stringify(options ?? {}),
    }),
  getWorkflowSnapshots: (id: string) =>
    request<WorkflowSnapshotDto[]>(`/workflows/${id}/snapshots`),
  restoreWorkflowSnapshot: (id: string, snapshotId: string) =>
    request<WorkflowDto>(`/workflows/${id}/snapshots/${snapshotId}/restore`, {
      method: 'POST',
    }),
  getProjects: () => request<ProjectDto[]>('/projects'),
  createProject: (data: { name: string }) =>
    request<ProjectDto>('/projects', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateProject: (id: string, data: { name?: string }) =>
    request<ProjectDto>(`/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteProject: (id: string) =>
    request<void>(`/projects/${id}`, { method: 'DELETE' }),
  getProjectMembers: (id: string) => request<ProjectMemberDto[]>(`/projects/${id}/members`),
  addProjectMember: (id: string, data: { userId: string; role: ProjectRole }) =>
    request<ProjectMemberDto>(`/projects/${id}/members`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  removeProjectMember: (id: string, userId: string) =>
    request<void>(`/projects/${id}/members/${userId}`, { method: 'DELETE' }),
  getCredentials: () => request<CredentialDto[]>('/credentials'),
  getCredentialsConfig: () => request<CredentialsConfigDto>('/credentials/config'),
  createCredential: (data: CreateCredentialPayload) =>
    request<CredentialDto>('/credentials', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateCredential: (id: string, data: Partial<CreateCredentialPayload>) =>
    request<CredentialDto>(`/credentials/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteCredential: (id: string) =>
    request<void>(`/credentials/${id}`, { method: 'DELETE' }),
  getTemplates: () => request<WorkflowTemplateMeta[]>('/templates'),
  getTemplate: (id: string) => request<WorkflowTemplate>(`/templates/${id}`),
  createWorkflowFromTemplate: (
    id: string,
    data?: { name?: string; projectId?: string | null },
  ) =>
    request<WorkflowDto>(`/workflows/from-template/${id}`, {
      method: 'POST',
      body: JSON.stringify(data ?? {}),
    }),
  listWorkflowTests: () => request<WorkflowTestSuiteSummary[]>('/workflow-tests'),
  recordWorkflowTest: (data: {
    slug: string;
    caseId?: string;
    workflow: WorkflowDto;
    execution: WorkflowExecution;
  }) =>
    request<WorkflowTestRecordResult>('/workflow-tests/record', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  runWorkflowTest: (slug: string) =>
    request<{
      slug: string;
      passed: boolean;
      results: Array<{ id: string; passed: boolean; durationMs: number; errors: string[] }>;
      junitPath: string;
    }>(`/workflow-tests/${encodeURIComponent(slug)}/run`, {
      method: 'POST',
    }),
};
