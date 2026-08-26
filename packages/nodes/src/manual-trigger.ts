import type { INodeType } from '@n8n-rebuild/shared';

export const manualTrigger: INodeType = {
  description: {
    displayName: 'Manual Trigger',
    name: 'manualTrigger',
    group: ['trigger'],
    description: 'Starts the workflow when you click Run',
    version: 1,
    defaults: { name: 'When clicking \'Run\'' },
    inputs: [],
    outputs: ['main'],
    properties: [],
  },

  async execute(context) {
    const input = context.getInputData();
    const items = input.length > 0 ? input : [{ json: {} }];
    return [items];
  },
};
