import { mergeItemJson } from '@n8n-rebuild/shared';
import type { INodeType } from '@n8n-rebuild/shared';

export const logOutput: INodeType = {
  description: {
    displayName: 'Log Output',
    name: 'logOutput',
    group: ['output'],
    description: 'Logs items to the execution result (and server console)',
    version: 1,
    defaults: { name: 'Log Output' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Message',
        name: 'message',
        type: 'string',
        default: 'Item {{ $itemIndex }}: {{ $json }}',
        description: 'Supports expressions like {{ $json.field }}. Defaults to full item JSON.',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();

    const output = items.map((item, index) => {
      const message = String(context.getNodeParameter('message', index) ?? '');
      console.log(`[logOutput] ${message}`);
      return mergeItemJson(item, { _log: message });
    });

    return [output];
  },
};
