import type { INodeType } from '@n8n-rebuild/shared';
import { mergeItemJson } from '@n8n-rebuild/shared';

type VectorRow = {
  id: string;
  vector: number[];
  payload: Record<string, unknown>;
};

/** Process-local in-memory vector store (learning stand-in for pgvector/Qdrant). */
const collections = new Map<string, VectorRow[]>();

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    dot += av * bv;
    normA += av * av;
    normB += bv * bv;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function parseVector(raw: unknown): number[] {
  if (Array.isArray(raw)) return raw.map(Number);
  if (typeof raw === 'string' && raw.trim()) {
    return (JSON.parse(raw) as unknown[]).map(Number);
  }
  throw new Error('embedding/vector must be a number array');
}

export const vectorStoreNode: INodeType = {
  description: {
    displayName: 'Vector Store',
    name: 'vectorStore',
    group: ['ai'],
    description: 'In-memory vector upsert/query (cosine). Resets when the API process restarts.',
    version: 1,
    defaults: { name: 'Vector Store' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'string',
        default: 'upsert',
        description: 'upsert | query | clear',
      },
      {
        displayName: 'Collection',
        name: 'collection',
        type: 'string',
        default: 'default',
        required: true,
      },
      {
        displayName: 'Document ID',
        name: 'documentId',
        type: 'string',
        default: '{{ $json.chunkIndex }}',
        description: 'Used for upsert',
      },
      {
        displayName: 'Top K',
        name: 'topK',
        type: 'number',
        default: 3,
        description: 'Used for query',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const output = [];

    for (let index = 0; index < items.length; index++) {
      const operation = String(context.getNodeParameter('operation', index) ?? 'upsert').toLowerCase();
      const collection = String(context.getNodeParameter('collection', index) ?? 'default').trim() || 'default';

      if (operation === 'clear') {
        collections.set(collection, []);
        output.push(
          mergeItemJson(items[index], {
            vectorOk: true,
            vectorCollection: collection,
            vectorCount: 0,
          }),
        );
        continue;
      }

      const rows = collections.get(collection) ?? [];
      const embedding = parseVector(items[index]?.json.embedding);

      if (operation === 'query') {
        const topK = Math.max(1, Number(context.getNodeParameter('topK', index) ?? 3));
        const matches = rows
          .map((row) => ({
            id: row.id,
            score: cosineSimilarity(embedding, row.vector),
            payload: row.payload,
          }))
          .sort((a, b) => b.score - a.score)
          .slice(0, topK);

        output.push(
          mergeItemJson(items[index], {
            vectorOk: true,
            vectorMatches: matches,
            vectorCollection: collection,
            context: matches.map((m) => String(m.payload.text ?? m.payload.chunk ?? '')).join('\n---\n'),
          }),
        );
        continue;
      }

      const documentId = String(context.getNodeParameter('documentId', index) ?? crypto.randomUUID());
      const payload = {
        text: items[index]?.json.chunk ?? items[index]?.json.message ?? items[index]?.json.text,
        ...Object.fromEntries(
          Object.entries(items[index]?.json ?? {}).filter(([key]) => key !== 'embedding'),
        ),
      };

      const next = rows.filter((row) => row.id !== documentId);
      next.push({ id: documentId, vector: embedding, payload });
      collections.set(collection, next);

      output.push(
        mergeItemJson(items[index], {
          vectorOk: true,
          vectorUpserted: documentId,
          vectorCollection: collection,
          vectorCount: next.length,
        }),
      );
    }

    return [output];
  },
};
