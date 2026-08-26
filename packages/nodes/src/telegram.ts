import type { INodeType } from '@n8n-rebuild/shared';
import { httpFetch, mergeItemJson } from '@n8n-rebuild/shared';

export const telegramNode: INodeType = {
  description: {
    displayName: 'Telegram',
    name: 'telegram',
    group: ['output'],
    description: 'Send a Telegram message via Bot API',
    version: 1,
    defaults: { name: 'Telegram' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['telegramApi'],
        default: '',
        required: true,
      },
      {
        displayName: 'Chat ID',
        name: 'chatId',
        type: 'string',
        default: '',
        required: true,
        description: 'Telegram chat ID (supports expressions)',
      },
      {
        displayName: 'Text',
        name: 'text',
        type: 'string',
        default: '{{ $json.message }}',
        required: true,
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const credentialId = String(context.getNodeParameter('credentialId', 0) ?? '').trim();
    if (!credentialId) throw new Error('Telegram credential is required');
    if (!context.getCredentials) throw new Error('Credential resolver unavailable');

    const credential = await context.getCredentials(credentialId);
    if (credential.type !== 'telegramApi') {
      throw new Error('Expected telegramApi credential');
    }

    const output = [];
    for (let index = 0; index < items.length; index++) {
      const chatId = String(context.getNodeParameter('chatId', index) ?? '').trim();
      const text = String(context.getNodeParameter('text', index) ?? '');
      if (!chatId) throw new Error('Chat ID is required');

      const url = `https://api.telegram.org/bot${credential.accessToken}/sendMessage`;
      const response = await httpFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text }),
      });
      const body = (await response.json()) as Record<string, unknown>;

      if (!response.ok || body.ok === false) {
        throw new Error(`Telegram sendMessage failed: ${JSON.stringify(body)}`);
      }

      output.push(
        mergeItemJson(items[index], {
          telegramOk: true,
          telegramResult: body.result,
        }),
      );
    }

    return [output];
  },
};
