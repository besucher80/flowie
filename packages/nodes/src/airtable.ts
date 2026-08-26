import type { INodeType } from '@n8n-rebuild/shared';
import { httpFetch, mergeItemJson } from '@n8n-rebuild/shared';

export const airtableNode: INodeType = {
  description: {
    displayName: 'Airtable',
    name: 'airtable',
    group: ['output'],
    description: 'Create a record in an Airtable table',
    version: 1,
    defaults: { name: 'Airtable' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['airtableApi'],
        default: '',
        required: true,
      },
      {
        displayName: 'Base ID',
        name: 'baseId',
        type: 'string',
        default: '',
        required: true,
      },
      {
        displayName: 'Table',
        name: 'table',
        type: 'string',
        default: 'Table 1',
        required: true,
      },
      {
        displayName: 'Fields (JSON)',
        name: 'fieldsJson',
        type: 'json',
        default: '{"Name":"{{ $json.message }}"}',
        required: true,
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const credentialId = String(context.getNodeParameter('credentialId', 0) ?? '').trim();
    if (!credentialId) throw new Error('Airtable credential is required');
    if (!context.getCredentials) throw new Error('Credential resolver unavailable');

    const credential = await context.getCredentials(credentialId);
    if (credential.type !== 'airtableApi') throw new Error('Expected airtableApi credential');

    const output = [];
    for (let index = 0; index < items.length; index++) {
      const baseId = String(context.getNodeParameter('baseId', index) ?? '').trim();
      const table = String(context.getNodeParameter('table', index) ?? '').trim();
      const rawFields = context.getNodeParameter('fieldsJson', index);
      if (!baseId || !table) throw new Error('Base ID and Table are required');

      const fields =
        typeof rawFields === 'object' && rawFields && !Array.isArray(rawFields)
          ? (rawFields as Record<string, unknown>)
          : (JSON.parse(String(rawFields ?? '{}')) as Record<string, unknown>);

      const url = `https://api.airtable.com/v0/${encodeURIComponent(baseId)}/${encodeURIComponent(table)}`;
      const response = await httpFetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${credential.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ fields }),
      });
      const body = (await response.json()) as Record<string, unknown>;
      if (!response.ok) {
        throw new Error(`Airtable create failed (${response.status}): ${JSON.stringify(body)}`);
      }

      output.push(mergeItemJson(items[index], { airtableOk: true, airtableRecord: body }));
    }

    return [output];
  },
};
