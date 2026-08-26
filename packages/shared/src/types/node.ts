import type { CredentialType, ICredentialData } from './credentials.js';
import type { INodeExecutionData } from './workflow.js';

export interface INodeTypeDescription {
  displayName: string;
  name: string;
  group: ('trigger' | 'transform' | 'output' | 'ai')[];
  description: string;
  version: number;
  defaults: { name: string };
  inputs: string[];
  outputs: string[];
  properties: INodeProperty[];
}

export interface INodeProperty {
  displayName: string;
  name: string;
  type: 'string' | 'number' | 'boolean' | 'json' | 'credential';
  default?: unknown;
  required?: boolean;
  description?: string;
  credentialTypes?: CredentialType[];
}

export interface IExecuteFunctions {
  getInputData(inputIndex?: number): INodeExecutionData[];
  getNodeParameter(name: string, itemIndex?: number): unknown;
  getCredentials?(credentialId: string): Promise<ICredentialData>;
  executeWorkflow?(
    workflowId: string,
    items: INodeExecutionData[],
  ): Promise<INodeExecutionData[]>;
  wait?(ms: number): Promise<void>;
  sendWebhookResponse?(response: {
    statusCode: number;
    body: unknown;
    headers?: Record<string, string>;
  }): void;
}

export interface INodeType {
  description: INodeTypeDescription;
  execute(context: IExecuteFunctions): Promise<INodeExecutionData[][]>;
}
