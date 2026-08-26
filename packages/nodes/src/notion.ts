import type { INodeType } from '@n8n-rebuild/shared';
import { httpFetch, mergeItemJson } from '@n8n-rebuild/shared';

export const notionNode: INodeType = {
  description: {
    displayName: 'Notion',
    name: 'notion',
    group: ['output'],
    description: 'Create a Notion page in a parent page or database',
    version: 1,
    defaults: { name: 'Notion' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['notionApi'],
        default: '',
        required: true,
      },
      {
        displayName: 'Parent Page ID',
        name: 'parentPageId',
        type: 'string',
        default: '',
        required: true,
        description: 'Notion page ID (dashes optional)',
      },
      {
        displayName: 'Title',
        name: 'title',
        type: 'string',
        default: '{{ $json.message }}',
        required: true,
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const credentialId = String(context.getNodeParameter('credentialId', 0) ?? '').trim();
    if (!credentialId) throw new Error('Notion credential is required');
    if (!context.getCredentials) throw new Error('Credential resolver unavailable');

    const credential = await context.getCredentials(credentialId);
    if (credential.type !== 'notionApi') throw new Error('Expected notionApi credential');

    const output = [];
    for (let index = 0; index < items.length; index++) {
      const parentPageId = String(context.getNodeParameter('parentPageId', index) ?? '')
        .trim()
        .replace(/-/g, '');
      const title = String(context.getNodeParameter('title', index) ?? 'Untitled');
      if (!parentPageId) throw new Error('Parent Page ID is required');

      const response = await httpFetch('https://api.notion.com/v1/pages', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${credential.accessToken}`,
          'Content-Type': 'application/json',
          'Notion-Version': '2022-06-28',
        },
        body: JSON.stringify({
          parent: { page_id: parentPageId },
          properties: {
            title: {
              title: [{ text: { content: title.slice(0, 2000) } }],
            },
          },
        }),
      });
      const body = (await response.json()) as Record<string, unknown>;
      if (!response.ok) {
        throw new Error(`Notion create page failed (${response.status}): ${JSON.stringify(body)}`);
      }

      output.push(mergeItemJson(items[index], { notionOk: true, notionPage: body }));
    }

    return [output];
  },
};
