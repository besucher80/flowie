import type { INodeType } from '@n8n-rebuild/shared';
import { httpFetch, mergeItemJson } from '@n8n-rebuild/shared';

/** Create embeddings via OpenAI Embeddings API. */
export const embeddingsNode: INodeType = {
  description: {
    displayName: 'Embeddings',
    name: 'embeddings',
    group: ['ai'],
    description: 'Embed text with OpenAI (text-embedding-3-small by default)',
    version: 1,
    defaults: { name: 'Embeddings' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['openaiApi'],
        default: '',
        required: true,
      },
      {
        displayName: 'Model',
        name: 'model',
        type: 'string',
        default: 'text-embedding-3-small',
      },
      {
        displayName: 'Text',
        name: 'text',
        type: 'string',
        default: '{{ $json.chunk }}',
        required: true,
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const credentialId = String(context.getNodeParameter('credentialId', 0) ?? '').trim();
    if (!credentialId) throw new Error('OpenAI credential is required');
    if (!context.getCredentials) throw new Error('Credential resolver unavailable');

    const credential = await context.getCredentials(credentialId);
    if (credential.type !== 'openaiApi') throw new Error('Expected openaiApi credential');

    const output = [];
    for (let index = 0; index < items.length; index++) {
      const model = String(context.getNodeParameter('model', index) ?? 'text-embedding-3-small');
      const text = String(context.getNodeParameter('text', index) ?? '');
      if (!text) throw new Error('Text is required for embeddings');

      const response = await httpFetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${credential.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ model, input: text }),
      });
      const body = (await response.json()) as {
        data?: Array<{ embedding?: number[] }>;
        error?: { message?: string };
      };
      if (!response.ok) {
        throw new Error(
          `OpenAI embeddings failed (${response.status}): ${body.error?.message ?? JSON.stringify(body)}`,
        );
      }

      const embedding = body.data?.[0]?.embedding ?? [];
      output.push(
        mergeItemJson(items[index], {
          embedding,
          embeddingDims: embedding.length,
          embeddingModel: model,
        }),
      );
    }

    return [output];
  },
};
