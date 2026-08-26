import type { INodeType } from '@n8n-rebuild/shared';
import { httpFetch, mergeItemJson } from '@n8n-rebuild/shared';

export const twilioNode: INodeType = {
  description: {
    displayName: 'Twilio',
    name: 'twilio',
    group: ['output'],
    description: 'Send an SMS via Twilio',
    version: 1,
    defaults: { name: 'Twilio' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['twilioApi'],
        default: '',
        required: true,
      },
      {
        displayName: 'From',
        name: 'from',
        type: 'string',
        default: '',
        required: true,
        description: 'Twilio phone number in E.164',
      },
      {
        displayName: 'To',
        name: 'to',
        type: 'string',
        default: '',
        required: true,
      },
      {
        displayName: 'Body',
        name: 'body',
        type: 'string',
        default: '{{ $json.message }}',
        required: true,
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const credentialId = String(context.getNodeParameter('credentialId', 0) ?? '').trim();
    if (!credentialId) throw new Error('Twilio credential is required');
    if (!context.getCredentials) throw new Error('Credential resolver unavailable');

    const credential = await context.getCredentials(credentialId);
    if (credential.type !== 'twilioApi') throw new Error('Expected twilioApi credential');

    const output = [];
    for (let index = 0; index < items.length; index++) {
      const from = String(context.getNodeParameter('from', index) ?? '').trim();
      const to = String(context.getNodeParameter('to', index) ?? '').trim();
      const body = String(context.getNodeParameter('body', index) ?? '');
      if (!from || !to) throw new Error('From and To are required');

      const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(credential.accountSid)}/Messages.json`;
      const auth = Buffer.from(`${credential.accountSid}:${credential.authToken}`).toString('base64');
      const form = new URLSearchParams({ From: from, To: to, Body: body });

      const response = await httpFetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      });
      const result = (await response.json()) as Record<string, unknown>;
      if (!response.ok) {
        throw new Error(`Twilio SMS failed (${response.status}): ${JSON.stringify(result)}`);
      }

      output.push(mergeItemJson(items[index], { twilioOk: true, twilioMessage: result }));
    }

    return [output];
  },
};
