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

export const geminiChatNode: INodeType = {
  description: {
    displayName: 'Google Gemini Chat',
    name: 'geminiChat',
    group: ['ai'],
    description: 'Chat completion via Google Gemini API',
    version: 1,
    defaults: { name: 'Gemini Chat' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['geminiApi'],
        default: '',
        required: true,
      },
      {
        displayName: 'Model',
        name: 'model',
        type: 'string',
        default: 'gemini-2.0-flash',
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
    if (!credentialId) throw new Error('Gemini credential is required');
    if (!context.getCredentials) throw new Error('Credential resolver unavailable');

    const credential = await context.getCredentials(credentialId);
    if (credential.type !== 'geminiApi') throw new Error('Expected geminiApi credential');

    const output = [];
    for (let index = 0; index < items.length; index++) {
      const model = String(context.getNodeParameter('model', index) ?? 'gemini-2.0-flash');
      const systemPrompt = String(context.getNodeParameter('systemPrompt', index) ?? '');
      const userMessage = String(context.getNodeParameter('userMessage', index) ?? '');
      const prior = parseMemory(items[index]?.json.memory).filter((m) => m.role !== 'system');

      const contents = [
        ...prior.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        { role: 'user', parts: [{ text: userMessage }] },
      ];

      const url = new URL(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      );
      url.searchParams.set('key', credential.accessToken);

      const response = await httpFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: systemPrompt ? { parts: [{ text: systemPrompt }] } : undefined,
          contents,
        }),
      });
      const body = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        error?: { message?: string };
      };
      if (!response.ok) {
        throw new Error(
          `Gemini chat failed (${response.status}): ${body.error?.message ?? JSON.stringify(body)}`,
        );
      }

      const reply =
        body.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('') ?? '';
      const memory = [...prior, { role: 'user', content: userMessage }, { role: 'assistant', content: reply }];

      output.push(
        mergeItemJson(items[index], {
          message: reply,
          reply,
          memory,
          geminiModel: model,
        }),
      );
    }

    return [output];
  },
};
