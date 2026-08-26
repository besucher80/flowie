import { decodeBase64ToBuffer, getBinaryMetadata, mergeItemJson } from '@n8n-rebuild/shared';
import type { INodeType } from '@n8n-rebuild/shared';

export const extractFromBinary: INodeType = {
  description: {
    displayName: 'Extract from Binary',
    name: 'extractFromBinary',
    group: ['transform'],
    description: 'Extract binary data back into JSON fields',
    version: 1,
    defaults: { name: 'Extract from Binary' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Binary Property Name',
        name: 'binaryPropertyName',
        type: 'string',
        default: 'data',
      },
      {
        displayName: 'Destination Field',
        name: 'destinationField',
        type: 'string',
        default: 'content',
        description: 'JSON field to write extracted content into',
      },
      {
        displayName: 'Output Mode',
        name: 'outputMode',
        type: 'string',
        default: 'text',
        description: 'text | base64 | metadata',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();

    const output = items.map((item, index) => {
      const binaryPropertyName = String(
        context.getNodeParameter('binaryPropertyName', index) ?? 'data',
      );
      const destinationField = String(
        context.getNodeParameter('destinationField', index) ?? 'content',
      );
      const outputMode = String(context.getNodeParameter('outputMode', index) ?? 'text');

      const binary = item.binary?.[binaryPropertyName];
      if (!binary) {
        throw new Error(`Binary property "${binaryPropertyName}" not found on item`);
      }

      let extracted: unknown;
      if (outputMode === 'metadata') {
        extracted = getBinaryMetadata(binary);
      } else if (outputMode === 'base64') {
        extracted = binary.data;
      } else {
        extracted = decodeBase64ToBuffer(binary.data).toString('utf8');
      }

      return mergeItemJson(item, { [destinationField]: extracted });
    });

    return [output];
  },
};
