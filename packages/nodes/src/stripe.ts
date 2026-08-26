import type { INodeType } from '@n8n-rebuild/shared';
import { httpFetch, mergeItemJson } from '@n8n-rebuild/shared';

export const stripeNode: INodeType = {
  description: {
    displayName: 'Stripe',
    name: 'stripe',
    group: ['transform'],
    description: 'List recent Stripe charges',
    version: 1,
    defaults: { name: 'Stripe' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['stripeApi'],
        default: '',
        required: true,
      },
      {
        displayName: 'Limit',
        name: 'limit',
        type: 'number',
        default: 5,
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const credentialId = String(context.getNodeParameter('credentialId', 0) ?? '').trim();
    if (!credentialId) throw new Error('Stripe credential is required');
    if (!context.getCredentials) throw new Error('Credential resolver unavailable');

    const credential = await context.getCredentials(credentialId);
    if (credential.type !== 'stripeApi') throw new Error('Expected stripeApi credential');

    const output = [];
    for (let index = 0; index < items.length; index++) {
      const limit = Number(context.getNodeParameter('limit', index) ?? 5);
      const url = new URL('https://api.stripe.com/v1/charges');
      url.searchParams.set('limit', String(Math.min(Math.max(limit, 1), 100)));

      const response = await httpFetch(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${credential.accessToken}`,
        },
      });
      const body = (await response.json()) as Record<string, unknown>;
      if (!response.ok) {
        throw new Error(`Stripe list charges failed (${response.status}): ${JSON.stringify(body)}`);
      }

      output.push(mergeItemJson(items[index], { stripeOk: true, stripeCharges: body }));
    }

    return [output];
  },
};
