import type { INodeExecutionData, INodeType } from '@n8n-rebuild/shared';

function getFieldValue(json: Record<string, unknown>, field: string): unknown {
  if (!field) return undefined;
  return field.split('.').reduce<unknown>((current, key) => {
    if (current && typeof current === 'object' && key in (current as Record<string, unknown>)) {
      return (current as Record<string, unknown>)[key];
    }
    return undefined;
  }, json);
}

export const splitOutNode: INodeType = {
  description: {
    displayName: 'Split Out',
    name: 'splitOut',
    group: ['transform'],
    description: 'Split an array field into separate items',
    version: 1,
    defaults: { name: 'Split Out' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Field',
        name: 'field',
        type: 'string',
        default: 'items',
        required: true,
        description: 'Array field on each item to split (dot notation supported)',
      },
      {
        displayName: 'Include Other Fields',
        name: 'includeOtherFields',
        type: 'boolean',
        default: true,
        description: 'Keep sibling fields on each split item',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const output: INodeExecutionData[] = [];

    items.forEach((item, index) => {
      const field = String(context.getNodeParameter('field', index) ?? 'items');
      const includeOther = Boolean(context.getNodeParameter('includeOtherFields', index) ?? true);
      const value = getFieldValue(item.json, field);

      if (!Array.isArray(value)) {
        output.push(item);
        return;
      }

      for (const entry of value) {
        if (includeOther) {
          const rest = { ...item.json };
          // remove the array field top-level key only when simple path
          const top = field.split('.')[0];
          delete rest[top];
          output.push({
            json: {
              ...rest,
              [top]: entry,
            },
            binary: item.binary,
          });
        } else {
          output.push({
            json: typeof entry === 'object' && entry !== null && !Array.isArray(entry)
              ? (entry as Record<string, unknown>)
              : { value: entry },
            binary: item.binary,
          });
        }
      }
    });

    return [output];
  },
};
