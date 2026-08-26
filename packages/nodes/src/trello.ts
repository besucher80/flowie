import type { INodeType } from '@n8n-rebuild/shared';
import { httpFetch, mergeItemJson } from '@n8n-rebuild/shared';

export const trelloNode: INodeType = {
  description: {
    displayName: 'Trello',
    name: 'trello',
    group: ['output'],
    description: 'Create a card on a Trello list',
    version: 1,
    defaults: { name: 'Trello' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['trelloApi'],
        default: '',
        required: true,
      },
      {
        displayName: 'List ID',
        name: 'listId',
        type: 'string',
        default: '',
        required: true,
      },
      {
        displayName: 'Card Name',
        name: 'name',
        type: 'string',
        default: '{{ $json.message }}',
        required: true,
      },
      {
        displayName: 'Description',
        name: 'desc',
        type: 'string',
        default: '',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const credentialId = String(context.getNodeParameter('credentialId', 0) ?? '').trim();
    if (!credentialId) throw new Error('Trello credential is required');
    if (!context.getCredentials) throw new Error('Credential resolver unavailable');

    const credential = await context.getCredentials(credentialId);
    if (credential.type !== 'trelloApi') throw new Error('Expected trelloApi credential');

    const output = [];
    for (let index = 0; index < items.length; index++) {
      const listId = String(context.getNodeParameter('listId', index) ?? '').trim();
      const name = String(context.getNodeParameter('name', index) ?? '').trim();
      const desc = String(context.getNodeParameter('desc', index) ?? '');
      if (!listId || !name) throw new Error('List ID and Card Name are required');

      const url = new URL('https://api.trello.com/1/cards');
      url.searchParams.set('idList', listId);
      url.searchParams.set('name', name);
      if (desc) url.searchParams.set('desc', desc);
      url.searchParams.set('key', credential.apiKey);
      url.searchParams.set('token', credential.token);

      const response = await httpFetch(url, { method: 'POST' });
      const body = (await response.json()) as Record<string, unknown>;
      if (!response.ok) {
        throw new Error(`Trello create card failed (${response.status}): ${JSON.stringify(body)}`);
      }

      output.push(mergeItemJson(items[index], { trelloOk: true, trelloCard: body }));
    }

    return [output];
  },
};
