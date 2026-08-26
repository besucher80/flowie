import type { INodeType } from '@n8n-rebuild/shared';
import { mergeItemJson } from '@n8n-rebuild/shared';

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

/** In-workflow chat memory carried on the item as `memory`. */
export const simpleMemoryNode: INodeType = {
  description: {
    displayName: 'Simple Memory',
    name: 'simpleMemory',
    group: ['ai'],
    description: 'Append/clear/get conversation memory on the current item',
    version: 1,
    defaults: { name: 'Simple Memory' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'string',
        default: 'append',
        description: 'append | clear | get',
      },
      {
        displayName: 'Role',
        name: 'role',
        type: 'string',
        default: 'user',
        description: 'Used for append: user | assistant | system',
      },
      {
        displayName: 'Content',
        name: 'content',
        type: 'string',
        default: '{{ $json.message }}',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const output = [];

    for (let index = 0; index < items.length; index++) {
      const operation = String(context.getNodeParameter('operation', index) ?? 'append').toLowerCase();
      const prior = parseMemory(items[index]?.json.memory);

      if (operation === 'clear') {
        output.push(mergeItemJson(items[index], { memory: [], memoryCount: 0 }));
        continue;
      }

      if (operation === 'get') {
        output.push(
          mergeItemJson(items[index], {
            memory: prior,
            memoryCount: prior.length,
          }),
        );
        continue;
      }

      const role = String(context.getNodeParameter('role', index) ?? 'user').trim() || 'user';
      const content = String(context.getNodeParameter('content', index) ?? '');
      const memory = [...prior, { role, content }];
      output.push(mergeItemJson(items[index], { memory, memoryCount: memory.length }));
    }

    return [output];
  },
};
