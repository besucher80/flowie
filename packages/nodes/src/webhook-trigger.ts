import type { INodeType } from '@n8n-rebuild/shared';

export const webhookTrigger: INodeType = {
  description: {
    displayName: 'Webhook',
    name: 'webhookTrigger',
    group: ['trigger'],
    description:
      'Starts the workflow on HTTP request. Pair with "Respond to Webhook" for a custom response body.',
    version: 1,
    defaults: { name: 'Webhook' },
    inputs: [],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Path',
        name: 'path',
        type: 'string',
        default: 'my-webhook',
        description: 'Unique URL path segment (letters, numbers, hyphens)',
        required: true,
      },
      {
        displayName: 'HTTP Methods',
        name: 'httpMethod',
        type: 'string',
        default: 'POST',
        description: 'Allowed method: GET, POST, PUT, DELETE or ANY',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    return [items.length > 0 ? items : [{ json: {} }]];
  },
};
