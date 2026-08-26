import { httpFetch, mergeItemJson } from '@n8n-rebuild/shared';
import type { INodeType } from '@n8n-rebuild/shared';

export const slackWebhook: INodeType = {
  description: {
    displayName: 'Slack Webhook',
    name: 'slackWebhook',
    group: ['output'],
    description: 'Post a message to a Slack Incoming Webhook',
    version: 1,
    defaults: { name: 'Slack Webhook' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Webhook URL',
        name: 'webhookUrl',
        type: 'string',
        default: '',
        required: true,
        description: 'Slack Incoming Webhook URL (https://hooks.slack.com/...)',
      },
      {
        displayName: 'Text',
        name: 'text',
        type: 'string',
        default: 'Hello from n8n-rebuild: {{ $json.message }}',
        required: true,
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
      const text = String(context.getNodeParameter('text', index) ?? '');
      const response = await httpFetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });

      if (!response.ok) {
        const body = await response.text();
        throw new Error(`Slack webhook failed (${response.status}): ${body}`);
      }

      output.push(
        mergeItemJson(items[index], {
          slackOk: true,
          slackStatus: response.status,
        }),
      );
    }

    return [output];
  },
};
