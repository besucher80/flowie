import type { INodeType } from '@n8n-rebuild/shared';
import { httpFetch, mergeItemJson } from '@n8n-rebuild/shared';

type ChatMessage = { role: string; content: string };

function parseMemory(raw: unknown): ChatMessage[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is ChatMessage => {
      return (
        Boolean(entry) &&
        typeof entry === 'object' &&
        typeof (entry as ChatMessage).role === 'string' &&
        typeof (entry as ChatMessage).content === 'string'
      );
    })
    .map((entry) => ({ role: entry.role, content: entry.content }));
}

export const openaiChatNode: INodeType = {
  description: {
    displayName: 'OpenAI Chat',
    name: 'openaiChat',
    group: ['ai'],
    description: 'Chat completion via OpenAI API',
    version: 1,
    defaults: { name: 'OpenAI Chat' },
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
        default: 'gpt-4o-mini',
      },
      {
        displayName: 'System Prompt',
        name: 'systemPrompt',
        type: 'string',
        default: 'You are a helpful assistant.',
      },
      {
        displayName: 'User Message',
        name: 'userMessage',
        type: 'string',
        default: '{{ $json.message }}',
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
      const model = String(context.getNodeParameter('model', index) ?? 'gpt-4o-mini');
      const systemPrompt = String(context.getNodeParameter('systemPrompt', index) ?? '');
      const userMessage = String(context.getNodeParameter('userMessage', index) ?? '');
      const prior = parseMemory(items[index]?.json.memory);

      const messages: ChatMessage[] = [];
      if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
      messages.push(...prior.filter((m) => m.role !== 'system'));
      messages.push({ role: 'user', content: userMessage });

      const response = await httpFetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${credential.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ model, messages }),
      });
      const body = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        error?: { message?: string };
      };
      if (!response.ok) {
        throw new Error(`OpenAI chat failed (${response.status}): ${body.error?.message ?? JSON.stringify(body)}`);
      }

      const reply = body.choices?.[0]?.message?.content ?? '';
      const memory = [
        ...prior.filter((m) => m.role !== 'system'),
        { role: 'user', content: userMessage },
        { role: 'assistant', content: reply },
      ];

      output.push(
        mergeItemJson(items[index], {
          message: reply,
          reply,
          memory,
          openaiModel: model,
        }),
      );
    }

    return [output];
  },
};
