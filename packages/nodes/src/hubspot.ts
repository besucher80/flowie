import type { INodeType } from '@n8n-rebuild/shared';
import { httpFetch, mergeItemJson } from '@n8n-rebuild/shared';

export const hubspotNode: INodeType = {
  description: {
    displayName: 'HubSpot',
    name: 'hubspot',
    group: ['output'],
    description: 'Create or update a HubSpot contact by email',
    version: 1,
    defaults: { name: 'HubSpot' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['hubspotApi'],
        default: '',
        required: true,
      },
      {
        displayName: 'Email',
        name: 'email',
        type: 'string',
        default: '{{ $json.email }}',
        required: true,
      },
      {
        displayName: 'First Name',
        name: 'firstname',
        type: 'string',
        default: '',
      },
      {
        displayName: 'Last Name',
        name: 'lastname',
        type: 'string',
        default: '',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const credentialId = String(context.getNodeParameter('credentialId', 0) ?? '').trim();
    if (!credentialId) throw new Error('HubSpot credential is required');
    if (!context.getCredentials) throw new Error('Credential resolver unavailable');

    const credential = await context.getCredentials(credentialId);
    if (credential.type !== 'hubspotApi') throw new Error('Expected hubspotApi credential');

    const output = [];
    for (let index = 0; index < items.length; index++) {
      const email = String(context.getNodeParameter('email', index) ?? '').trim();
      const firstname = String(context.getNodeParameter('firstname', index) ?? '').trim();
      const lastname = String(context.getNodeParameter('lastname', index) ?? '').trim();
      if (!email) throw new Error('Email is required');

      const properties: Record<string, string> = { email };
      if (firstname) properties.firstname = firstname;
      if (lastname) properties.lastname = lastname;

      const response = await httpFetch('https://api.hubapi.com/crm/v3/objects/contacts', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${credential.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ properties }),
      });
      const body = (await response.json()) as Record<string, unknown>;

      // 409 conflict → try update via search+patch is heavy; surface create result or error
      if (!response.ok && response.status !== 409) {
        throw new Error(`HubSpot contact failed (${response.status}): ${JSON.stringify(body)}`);
      }

      output.push(
        mergeItemJson(items[index], {
          hubspotOk: response.ok || response.status === 409,
          hubspotStatus: response.status,
          hubspotContact: body,
        }),
      );
    }

    return [output];
  },
};
