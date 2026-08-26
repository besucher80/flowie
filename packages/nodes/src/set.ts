import { mergeItemJson } from '@n8n-rebuild/shared';
import type { INodeType } from '@n8n-rebuild/shared';

export const setNode: INodeType = {
  description: {
    displayName: 'Set',
    name: 'set',
    group: ['transform'],
    description: 'Set values on items (supports expressions like {{ $json.field }})',
    version: 1,
    defaults: { name: 'Set' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Values (JSON)',
        name: 'values',
        type: 'json',
        default: '{"message": "Hello {{ $json.name }}"}',
        description: 'JSON object to merge. Use {{ $json.field }} for dynamic values.',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();

    const output = items.map((item, index) => {
      const valuesRaw = context.getNodeParameter('values', index);

      let values: Record<string, unknown> = {};
      if (typeof valuesRaw === 'string') {
        try {
          values = JSON.parse(valuesRaw) as Record<string, unknown>;
        } catch {
          values = { message: valuesRaw };
        }
      } else if (typeof valuesRaw === 'object' && valuesRaw !== null) {
        values = valuesRaw as Record<string, unknown>;
      }

      return mergeItemJson(item, values);
    });

    return [output];
  },
};
