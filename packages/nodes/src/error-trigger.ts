import type { INodeType } from '@n8n-rebuild/shared';

export const errorTrigger: INodeType = {
  description: {
    displayName: 'Error Trigger',
    name: 'errorTrigger',
    group: ['trigger'],
    description: 'Starts when another workflow fails and calls this error workflow',
    version: 1,
    defaults: { name: 'On Error' },
    inputs: [],
    outputs: ['main'],
    properties: [],
  },

  async execute(context) {
    const items = context.getInputData();
    return [items.length > 0 ? items : [{ json: {} }]];
  },
};
