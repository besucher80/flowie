import type { INodeType } from '@n8n-rebuild/shared';
import { mergeItemJson } from '@n8n-rebuild/shared';
import pg from 'pg';

export const postgresNode: INodeType = {
  description: {
    displayName: 'Postgres',
    name: 'postgres',
    group: ['transform'],
    description: 'Run a SQL query against PostgreSQL',
    version: 1,
    defaults: { name: 'Postgres' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['postgres'],
        default: '',
        required: true,
      },
      {
        displayName: 'Query',
        name: 'query',
        type: 'string',
        default: 'SELECT 1 AS ok',
        required: true,
        description: 'Supports expressions in the query string',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const credentialId = String(context.getNodeParameter('credentialId', 0) ?? '').trim();
    if (!credentialId) throw new Error('Postgres credential is required');
    if (!context.getCredentials) throw new Error('Credential resolver unavailable');

    const credential = await context.getCredentials(credentialId);
    if (credential.type !== 'postgres') {
      throw new Error('Expected postgres credential');
    }

    const client = new pg.Client({
      connectionString: credential.connectionString,
      connectionTimeoutMillis: 5000,
    });
    await client.connect();

    try {
      const output = [];
      for (let index = 0; index < items.length; index++) {
        const query = String(context.getNodeParameter('query', index) ?? '').trim();
        if (!query) throw new Error('Query is required');
        const result = await client.query(query);
        output.push(
          mergeItemJson(items[index], {
            rowCount: result.rowCount ?? result.rows.length,
            rows: result.rows,
          }),
        );
      }
      return [output];
    } finally {
      await client.end();
    }
  },
};
