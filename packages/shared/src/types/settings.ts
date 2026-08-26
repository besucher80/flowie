export interface INodeSettings {
  retryOnFail?: boolean;
  maxRetries?: number;
  waitBetweenRetriesMs?: number;
  continueOnFail?: boolean;
}

export interface IWorkflowSettings {
  errorWorkflowId?: string | null;
}
