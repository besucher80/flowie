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

export const anthropicChatNode: INodeType = {
  description: {
    displayName: 'Anthropic Chat',
    name: 'anthropicChat',
    group: ['ai'],
    description: 'Chat completion via Anthropic Messages API',
    version: 1,
    defaults: { name: 'Anthropic Chat' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['anthropicApi'],
        default: '',
        required: true,
      },
      {
        displayName: 'Model',
        name: 'model',
        type: 'string',
        default: 'claude-3-5-haiku-latest',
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
    if (!credentialId) throw new Error('Anthropic credential is required');
    if (!context.getCredentials) throw new Error('Credential resolver unavailable');

    const credential = await context.getCredentials(credentialId);
    if (credential.type !== 'anthropicApi') throw new Error('Expected anthropicApi credential');

    const output = [];
    for (let index = 0; index < items.length; index++) {
      const model = String(context.getNodeParameter('model', index) ?? 'claude-3-5-haiku-latest');
      const systemPrompt = String(context.getNodeParameter('systemPrompt', index) ?? '');
      const userMessage = String(context.getNodeParameter('userMessage', index) ?? '');
      const prior = parseMemory(items[index]?.json.memory).filter((m) => m.role !== 'system');

      const messages = [
        ...prior.map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: m.content,
        })),
        { role: 'user', content: userMessage },
      ];

      const response = await httpFetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': credential.accessToken,
          'anthropic-version': '2023-06-01',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          max_tokens: 1024,
          system: systemPrompt || undefined,
          messages,
        }),
      });
      const body = (await response.json()) as {
        content?: Array<{ type?: string; text?: string }>;
        error?: { message?: string };
      };
      if (!response.ok) {
        throw new Error(
          `Anthropic chat failed (${response.status}): ${body.error?.message ?? JSON.stringify(body)}`,
        );
      }

      const reply =
        body.content?.filter((block) => block.type === 'text').map((block) => block.text ?? '').join('\n') ??
        '';
      const memory = [...prior, { role: 'user', content: userMessage }, { role: 'assistant', content: reply }];

      output.push(
        mergeItemJson(items[index], {
          message: reply,
          reply,
          memory,
          anthropicModel: model,
        }),
      );
    }

    return [output];
  },
};
