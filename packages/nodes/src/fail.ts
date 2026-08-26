import type { INodeType } from '@n8n-rebuild/shared';

export const failNode: INodeType = {
  description: {
    displayName: 'Fail',
    name: 'fail',
    group: ['output'],
    description: 'Always throws an error (useful for testing error handling)',
    version: 1,
    defaults: { name: 'Fail' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Error Message',
        name: 'message',
        type: 'string',
        default: 'Intentional failure for testing',
      },
    ],
  },

  async execute(context) {
    const message = String(context.getNodeParameter('message', 0) ?? 'Intentional failure');
    throw new Error(message);
  },
};
