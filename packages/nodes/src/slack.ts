import type { INodeType } from '@n8n-rebuild/shared';
import { httpFetch, mergeItemJson } from '@n8n-rebuild/shared';

export const slackNode: INodeType = {
  description: {
    displayName: 'Slack',
    name: 'slack',
    group: ['output'],
    description: 'Post to Slack via Incoming Webhook or chat.postMessage',
    version: 1,
    defaults: { name: 'Slack' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Mode',
        name: 'mode',
        type: 'string',
        default: 'webhook',
        description: 'webhook | api',
      },
      {
        displayName: 'Webhook URL',
        name: 'webhookUrl',
        type: 'string',
        default: '',
        description: 'Required when mode=webhook',
      },
      {
        displayName: 'Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['slackApi'],
        default: '',
        description: 'Required when mode=api (Bot Token)',
      },
      {
        displayName: 'Channel',
        name: 'channel',
        type: 'string',
        default: '#general',
        description: 'Channel or user ID for chat.postMessage',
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
    const mode = String(context.getNodeParameter('mode', 0) ?? 'webhook').toLowerCase();

    const output = [];
    for (let index = 0; index < items.length; index++) {
      const text = String(context.getNodeParameter('text', index) ?? '');

      if (mode === 'api') {
        const credentialId = String(context.getNodeParameter('credentialId', index) ?? '').trim();
        if (!credentialId) throw new Error('Slack API credential is required');
        if (!context.getCredentials) throw new Error('Credential resolver unavailable');
        const credential = await context.getCredentials(credentialId);
        if (credential.type !== 'slackApi') {
          throw new Error('Expected slackApi credential');
        }

        const channel = String(context.getNodeParameter('channel', index) ?? '').trim();
        const response = await httpFetch('https://slack.com/api/chat.postMessage', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${credential.accessToken}`,
            'Content-Type': 'application/json; charset=utf-8',
          },
          body: JSON.stringify({ channel, text }),
        });
        const body = (await response.json()) as { ok?: boolean; error?: string };
        if (!body.ok) {
          throw new Error(`Slack chat.postMessage failed: ${body.error ?? 'unknown'}`);
        }

        output.push(mergeItemJson(items[index], { slackOk: true, slackMode: 'api', slackResult: body }));
        continue;
      }

      const webhookUrl = String(context.getNodeParameter('webhookUrl', index) ?? '').trim();
      if (!webhookUrl.startsWith('https://')) {
        throw new Error('Webhook URL must start with https://');
      }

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
          slackMode: 'webhook',
          slackStatus: response.status,
        }),
      );
    }

    return [output];
  },
};
