import type { INodeType } from '@n8n-rebuild/shared';
import { httpFetch, mergeItemJson } from '@n8n-rebuild/shared';

export const sendGridNode: INodeType = {
  description: {
    displayName: 'SendGrid',
    name: 'sendGrid',
    group: ['output'],
    description: 'Send a transactional email via SendGrid',
    version: 1,
    defaults: { name: 'SendGrid' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['sendGridApi'],
        default: '',
        required: true,
      },
      {
        displayName: 'From',
        name: 'from',
        type: 'string',
        default: 'noreply@example.com',
        required: true,
      },
      {
        displayName: 'To',
        name: 'to',
        type: 'string',
        default: '',
        required: true,
      },
      {
        displayName: 'Subject',
        name: 'subject',
        type: 'string',
        default: 'Message from n8n-rebuild',
        required: true,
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
    if (!credentialId) throw new Error('SendGrid credential is required');
    if (!context.getCredentials) throw new Error('Credential resolver unavailable');

    const credential = await context.getCredentials(credentialId);
    if (credential.type !== 'sendGridApi') throw new Error('Expected sendGridApi credential');

    const output = [];
    for (let index = 0; index < items.length; index++) {
      const from = String(context.getNodeParameter('from', index) ?? '').trim();
      const to = String(context.getNodeParameter('to', index) ?? '').trim();
      const subject = String(context.getNodeParameter('subject', index) ?? '');
      const text = String(context.getNodeParameter('text', index) ?? '');
      if (!from || !to) throw new Error('From and To are required');

      const response = await httpFetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${credential.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: to }] }],
          from: { email: from },
          subject,
          content: [{ type: 'text/plain', value: text }],
        }),
      });

      if (!response.ok) {
        const errBody = await response.text();
        throw new Error(`SendGrid send failed (${response.status}): ${errBody}`);
      }

      output.push(
        mergeItemJson(items[index], {
          sendGridOk: true,
          sendGridStatus: response.status,
        }),
      );
    }

    return [output];
  },
};
