import {
  createBinaryData,
  copyItem,
  getBinaryMetadata,
} from '@n8n-rebuild/shared';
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

export const convertToBinary: INodeType = {
  description: {
    displayName: 'Convert to Binary',
    name: 'convertToBinary',
    group: ['transform'],
    description: 'Convert text or base64 from JSON into a binary property on the item',
    version: 1,
    defaults: { name: 'Convert to Binary' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Source Field',
        name: 'sourceField',
        type: 'string',
        default: 'content',
        description: 'JSON field containing text or base64 (dot notation supported)',
        required: true,
      },
      {
        displayName: 'Source Mode',
        name: 'sourceMode',
        type: 'string',
        default: 'text',
        description: 'text | base64',
      },
      {
        displayName: 'Binary Property Name',
        name: 'binaryPropertyName',
        type: 'string',
        default: 'data',
      },
      {
        displayName: 'File Name',
        name: 'fileName',
        type: 'string',
        default: 'file.txt',
        description: 'Supports expressions, e.g. {{ $json.fileName }}',
      },
      {
        displayName: 'MIME Type',
        name: 'mimeType',
        type: 'string',
        default: 'text/plain',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();

    const output = items.map((item, index) => {
      const sourceField = String(context.getNodeParameter('sourceField', index) ?? 'content');
      const sourceMode = String(context.getNodeParameter('sourceMode', index) ?? 'text');
      const binaryPropertyName = String(
        context.getNodeParameter('binaryPropertyName', index) ?? 'data',
      );
      const fileName = String(context.getNodeParameter('fileName', index) ?? 'file.txt');
      const mimeType = String(context.getNodeParameter('mimeType', index) ?? 'text/plain');

      const sourceValue = getFieldValue(item.json, sourceField);
      if (sourceValue == null || sourceValue === '') {
        throw new Error(`Source field "${sourceField}" is empty`);
      }

      const binary = createBinaryData(String(sourceValue), {
        encoding: sourceMode === 'base64' ? 'base64' : 'text',
        fileName,
        mimeType,
      });

      const result = copyItem(item);
      result.binary = {
        ...(result.binary ?? {}),
        [binaryPropertyName]: binary,
      };
      result.json = {
        ...result.json,
        binaryProperty: binaryPropertyName,
        ...getBinaryMetadata(binary),
      };

      return result;
    });

    return [output];
  },
};
