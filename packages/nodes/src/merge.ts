import type { INodeExecutionData, INodeType } from '@n8n-rebuild/shared';

type MergeMode = 'append' | 'combine' | 'chooseBranch';

function deepMerge(
  left: Record<string, unknown>,
  right: Record<string, unknown>,
): Record<string, unknown> {
  return { ...left, ...right };
}

export const mergeNode: INodeType = {
  description: {
    displayName: 'Merge',
    name: 'merge',
    group: ['transform'],
    description: 'Combine items from two inputs (waits for both parents)',
    version: 1,
    defaults: { name: 'Merge' },
    inputs: ['main', 'main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Mode',
        name: 'mode',
        type: 'string',
        default: 'append',
        description: 'append | combine | chooseBranch',
      },
      {
        displayName: 'Choose Branch',
        name: 'chooseBranch',
        type: 'string',
        default: '0',
        description: 'When mode=chooseBranch: 0 (input 1) or 1 (input 2)',
      },
    ],
  },

  async execute(context) {
    const input0 = context.getInputData(0);
    const input1 = context.getInputData(1);
    const mode = String(context.getNodeParameter('mode', 0) ?? 'append') as MergeMode;

    if (mode === 'chooseBranch') {
      const branch = String(context.getNodeParameter('chooseBranch', 0) ?? '0');
      return [branch === '1' ? input1 : input0];
    }

    if (mode === 'combine') {
      const length = Math.max(input0.length, input1.length);
      const output: INodeExecutionData[] = [];
      for (let i = 0; i < length; i++) {
        const left = input0[i]?.json ?? {};
        const right = input1[i]?.json ?? {};
        output.push({
          json: deepMerge(left, right),
          binary: input1[i]?.binary ?? input0[i]?.binary,
        });
      }
      return [output];
    }

    // append
    return [[...input0, ...input1]];
  },
};
