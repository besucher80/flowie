import type { INodeType } from '@n8n-rebuild/shared';
import vm from 'node:vm';

export const codeNode: INodeType = {
  description: {
    displayName: 'Code',
    name: 'code',
    group: ['transform'],
    description: 'Run JavaScript in a sandbox (items available as $input)',
    version: 1,
    defaults: { name: 'Code' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'JavaScript',
        name: 'jsCode',
        type: 'json',
        default:
          'return $input.map((item) => ({ json: { ...item.json, processed: true } }));',
        description:
          'Return an array of { json } items. Use $input for incoming items. No require/import. Timeout 3s.',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const code = String(context.getNodeParameter('jsCode', 0) ?? '');

    const sandbox: Record<string, unknown> = {
      $input: items.map((item) => ({ json: { ...item.json }, binary: item.binary })),
      console: {
        log: (...args: unknown[]) => console.log('[code-node]', ...args),
      },
    };

    const script = new vm.Script(`(async () => { ${code}\n })()`, {
      filename: 'code-node.js',
    });
    const result = await script.runInNewContext(sandbox, { timeout: 3000 });

    if (!Array.isArray(result)) {
      throw new Error('Code node must return an array of items');
    }

    const output = result.map((entry, index) => {
      if (entry && typeof entry === 'object' && 'json' in entry) {
        const typed = entry as { json: Record<string, unknown>; binary?: (typeof items)[0]['binary'] };
        return {
          json: typed.json,
          ...(typed.binary ? { binary: typed.binary } : {}),
        };
      }
      if (entry && typeof entry === 'object') {
        return { json: entry as Record<string, unknown> };
      }
      return { json: { value: entry } };
    });

    return [output];
  },
};
