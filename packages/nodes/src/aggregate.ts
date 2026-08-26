import type { INodeType } from '@n8n-rebuild/shared';

export const aggregateNode: INodeType = {
  description: {
    displayName: 'Aggregate',
    name: 'aggregate',
    group: ['transform'],
    description: 'Combine all incoming items into one item',
    version: 1,
    defaults: { name: 'Aggregate' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Destination Field',
        name: 'destinationField',
        type: 'string',
        default: 'data',
        description: 'Field name that receives the array of item JSONs',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const field = String(context.getNodeParameter('destinationField', 0) ?? 'data');

    return [
      [
        {
          json: {
            [field]: items.map((item) => item.json),
            count: items.length,
          },
        },
      ],
    ];
  },
};
