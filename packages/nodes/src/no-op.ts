import type { INodeType } from '@n8n-rebuild/shared';

export const noOpNode: INodeType = {
  description: {
    displayName: 'No Operation',
    name: 'noOp',
    group: ['transform'],
    description: 'Pass items through unchanged',
    version: 1,
    defaults: { name: 'No Operation' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [],
  },

  async execute(context) {
    return [context.getInputData()];
  },
};
