import type { INodeType } from '@n8n-rebuild/shared';
import { mergeItemJson } from '@n8n-rebuild/shared';
import nodemailer from 'nodemailer';

export const sendEmailNode: INodeType = {
  description: {
    displayName: 'Send Email',
    name: 'sendEmail',
    group: ['output'],
    description: 'Send an email via SMTP',
    version: 1,
    defaults: { name: 'Send Email' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'SMTP Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['smtp'],
        default: '',
        required: true,
      },
      {
        displayName: 'From',
        name: 'from',
        type: 'string',
        default: '',
        required: true,
      },
      {
        displayName: 'To',
        name: 'to',
        type: 'string',
        default: '',
        required: true,
        description: 'Comma-separated recipients',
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
    if (!credentialId) throw new Error('SMTP credential is required');
    if (!context.getCredentials) throw new Error('Credential resolver unavailable');

    const credential = await context.getCredentials(credentialId);
    if (credential.type !== 'smtp') {
      throw new Error('Expected smtp credential');
    }

    const transporter = nodemailer.createTransport({
      host: credential.host,
      port: credential.port,
      secure: credential.secure,
      auth: {
        user: credential.user,
        pass: credential.password,
      },
    });

    try {
      const output = [];
      for (let index = 0; index < items.length; index++) {
        const from = String(context.getNodeParameter('from', index) ?? '').trim();
        const to = String(context.getNodeParameter('to', index) ?? '').trim();
        const subject = String(context.getNodeParameter('subject', index) ?? '');
        const text = String(context.getNodeParameter('text', index) ?? '');

        const info = await transporter.sendMail({ from, to, subject, text });
        output.push(
          mergeItemJson(items[index], {
            emailMessageId: info.messageId,
            emailAccepted: info.accepted,
            emailRejected: info.rejected,
          }),
        );
      }
      return [output];
    } finally {
      transporter.close();
    }
  },
};
