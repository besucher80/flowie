import type { INodeType } from '@n8n-rebuild/shared';
import { mergeItemJson } from '@n8n-rebuild/shared';
import mysql from 'mysql2/promise';

export const mysqlNode: INodeType = {
  description: {
    displayName: 'MySQL',
    name: 'mysql',
    group: ['transform'],
    description: 'Run a SQL query against MySQL',
    version: 1,
    defaults: { name: 'MySQL' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['mysql'],
        default: '',
        required: true,
      },
      {
        displayName: 'Query',
        name: 'query',
        type: 'string',
        default: 'SELECT 1 AS ok',
        required: true,
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const credentialId = String(context.getNodeParameter('credentialId', 0) ?? '').trim();
    if (!credentialId) throw new Error('MySQL credential is required');
    if (!context.getCredentials) throw new Error('Credential resolver unavailable');

    const credential = await context.getCredentials(credentialId);
    if (credential.type !== 'mysql') {
      throw new Error('Expected mysql credential');
    }

    const connection = await mysql.createConnection(credential.connectionString);
    try {
      const output = [];
      for (let index = 0; index < items.length; index++) {
        const query = String(context.getNodeParameter('query', index) ?? '').trim();
        if (!query) throw new Error('Query is required');
        const [rows, fields] = await connection.query(query);
        const rowArray = Array.isArray(rows) ? rows : [];
        output.push(
          mergeItemJson(items[index], {
            rowCount: rowArray.length,
            rows: rowArray,
            fieldCount: Array.isArray(fields) ? fields.length : 0,
          }),
        );
      }
      return [output];
    } finally {
      await connection.end();
    }
  },
};
