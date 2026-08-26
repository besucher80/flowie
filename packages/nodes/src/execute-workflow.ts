import type { INodeType } from '@n8n-rebuild/shared';

export const executeWorkflowNode: INodeType = {
  description: {
    displayName: 'Execute Workflow',
    name: 'executeWorkflow',
    group: ['transform'],
    description: 'Run another workflow and continue with its output items',
    version: 1,
    defaults: { name: 'Execute Workflow' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Workflow ID',
        name: 'workflowId',
        type: 'string',
        default: '',
        required: true,
        description: 'ID of the workflow to execute (must be accessible)',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const workflowId = String(context.getNodeParameter('workflowId', 0) ?? '').trim();

    if (!workflowId) {
      throw new Error('Workflow ID is required');
    }

    if (!context.executeWorkflow) {
      throw new Error('Sub-workflow execution is not available in this runtime');
    }

    const output = await context.executeWorkflow(workflowId, items);
    return [output];
  },
};
