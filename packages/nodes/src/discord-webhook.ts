import type { INodeType } from '@n8n-rebuild/shared';
import { httpFetch, mergeItemJson } from '@n8n-rebuild/shared';

export const discordWebhook: INodeType = {
  description: {
    displayName: 'Discord Webhook',
    name: 'discordWebhook',
    group: ['output'],
    description: 'Post a message to a Discord Incoming Webhook',
    version: 1,
    defaults: { name: 'Discord Webhook' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Webhook URL',
        name: 'webhookUrl',
        type: 'string',
        default: '',
        required: true,
        description: 'Discord webhook URL (https://discord.com/api/webhooks/...)',
      },
      {
        displayName: 'Content',
        name: 'content',
        type: 'string',
        default: 'Hello from n8n-rebuild: {{ $json.message }}',
        required: true,
      },
      {
        displayName: 'Username (optional)',
        name: 'username',
        type: 'string',
        default: '',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const webhookUrl = String(context.getNodeParameter('webhookUrl', 0) ?? '').trim();
    if (!webhookUrl.startsWith('https://')) {
      throw new Error('Webhook URL must start with https://');
    }

    const output = [];
    for (let index = 0; index < items.length; index++) {
      const content = String(context.getNodeParameter('content', index) ?? '');
      const username = String(context.getNodeParameter('username', index) ?? '').trim();
      const payload: Record<string, unknown> = { content };
      if (username) payload.username = username;

      const response = await httpFetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const body = await response.text();
        throw new Error(`Discord webhook failed (${response.status}): ${body}`);
      }

      output.push(
        mergeItemJson(items[index], {
          discordOk: true,
          discordStatus: response.status,
        }),
      );
    }

    return [output];
  },
};
