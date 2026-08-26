import type { INodeType } from '@n8n-rebuild/shared';

/** Split long text into overlapping chunks (one output item per chunk). */
export const textSplitterNode: INodeType = {
  description: {
    displayName: 'Text Splitter',
    name: 'textSplitter',
    group: ['ai'],
    description: 'Split text into overlapping chunks for RAG',
    version: 1,
    defaults: { name: 'Text Splitter' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Text',
        name: 'text',
        type: 'string',
        default: '{{ $json.message }}',
        required: true,
      },
      {
        displayName: 'Chunk Size',
        name: 'chunkSize',
        type: 'number',
        default: 500,
      },
      {
        displayName: 'Overlap',
        name: 'overlap',
        type: 'number',
        default: 50,
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const output = [];

    for (let index = 0; index < items.length; index++) {
      const text = String(context.getNodeParameter('text', index) ?? '');
      const chunkSize = Math.max(1, Number(context.getNodeParameter('chunkSize', index) ?? 500));
      const overlap = Math.max(0, Math.min(chunkSize - 1, Number(context.getNodeParameter('overlap', index) ?? 50)));

      if (!text) {
        output.push({
          json: { ...items[index]?.json, chunk: '', chunkIndex: 0, chunkCount: 0 },
          binary: items[index]?.binary,
        });
        continue;
      }

      const chunks: string[] = [];
      let start = 0;
      while (start < text.length) {
        const end = Math.min(text.length, start + chunkSize);
        chunks.push(text.slice(start, end));
        if (end >= text.length) break;
        start = end - overlap;
      }

      for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex++) {
        output.push({
          json: {
            ...items[index]?.json,
            chunk: chunks[chunkIndex],
            chunkIndex,
            chunkCount: chunks.length,
            message: chunks[chunkIndex],
          },
          binary: items[index]?.binary,
        });
      }
    }

    return [output];
  },
};
