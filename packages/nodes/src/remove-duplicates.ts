import type { INodeType } from '@n8n-rebuild/shared';

function getFieldValue(json: Record<string, unknown>, field: string): unknown {
  if (!field) return undefined;
  return field.split('.').reduce<unknown>((current, key) => {
    if (current && typeof current === 'object' && key in (current as Record<string, unknown>)) {
      return (current as Record<string, unknown>)[key];
    }
    return undefined;
  }, json);
}

export const removeDuplicatesNode: INodeType = {
  description: {
    displayName: 'Remove Duplicates',
    name: 'removeDuplicates',
    group: ['transform'],
    description: 'Drop items with duplicate values for a given field',
    version: 1,
    defaults: { name: 'Remove Duplicates' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Field',
        name: 'field',
        type: 'string',
        default: 'id',
        required: true,
        description: 'Field used as uniqueness key (empty = whole JSON)',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const field = String(context.getNodeParameter('field', 0) ?? 'id');
    const seen = new Set<string>();
    const output = [];

    for (let index = 0; index < items.length; index++) {
      const item = items[index];
      const value = field ? getFieldValue(item.json, field) : item.json;
      const key = JSON.stringify(value);
      if (seen.has(key)) continue;
      seen.add(key);
      output.push(item);
    }

    return [output];
  },
};
