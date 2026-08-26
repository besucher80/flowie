import type { INodeType } from '@n8n-rebuild/shared';
import { mergeItemJson } from '@n8n-rebuild/shared';
import { Redis } from 'ioredis';

export const redisNode: INodeType = {
  description: {
    displayName: 'Redis',
    name: 'redis',
    group: ['transform'],
    description: 'Get or set a Redis key',
    version: 1,
    defaults: { name: 'Redis' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['redis'],
        default: '',
        required: true,
      },
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'string',
        default: 'get',
        description: 'get | set',
      },
      {
        displayName: 'Key',
        name: 'key',
        type: 'string',
        default: 'my-key',
        required: true,
      },
      {
        displayName: 'Value',
        name: 'value',
        type: 'string',
        default: '{{ $json.message }}',
        description: 'Used when operation=set',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const credentialId = String(context.getNodeParameter('credentialId', 0) ?? '').trim();
    if (!credentialId) throw new Error('Redis credential is required');
    if (!context.getCredentials) throw new Error('Credential resolver unavailable');

    const credential = await context.getCredentials(credentialId);
    if (credential.type !== 'redis') {
      throw new Error('Expected redis credential');
    }

    const client = new Redis(credential.url, {
      maxRetriesPerRequest: 1,
      connectTimeout: 5000,
    });

    try {
      const output = [];
      for (let index = 0; index < items.length; index++) {
        const operation = String(context.getNodeParameter('operation', index) ?? 'get').toLowerCase();
        const key = String(context.getNodeParameter('key', index) ?? '').trim();
        if (!key) throw new Error('Key is required');

        if (operation === 'set') {
          const value = String(context.getNodeParameter('value', index) ?? '');
          await client.set(key, value);
          output.push(mergeItemJson(items[index], { redisOk: true, redisKey: key, redisValue: value }));
        } else {
          const value = await client.get(key);
          output.push(mergeItemJson(items[index], { redisKey: key, redisValue: value }));
        }
      }
      return [output];
    } finally {
      client.disconnect();
    }
  },
};
