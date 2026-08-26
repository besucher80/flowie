import type { INodeType } from '@n8n-rebuild/shared';
import { httpFetch, mergeItemJson } from '@n8n-rebuild/shared';

/** Append a row to a Google Sheet (values.append). Requires OAuth/access token with Sheets scope. */
export const googleSheetsNode: INodeType = {
  description: {
    displayName: 'Google Sheets',
    name: 'googleSheets',
    group: ['output'],
    description: 'Append a row to a Google Spreadsheet',
    version: 1,
    defaults: { name: 'Google Sheets' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['googleApi'],
        default: '',
        required: true,
      },
      {
        displayName: 'Spreadsheet ID',
        name: 'spreadsheetId',
        type: 'string',
        default: '',
        required: true,
      },
      {
        displayName: 'Range',
        name: 'range',
        type: 'string',
        default: 'Sheet1!A:Z',
        required: true,
        description: 'A1 notation range for append, e.g. Sheet1!A:Z',
      },
      {
        displayName: 'Values (JSON array)',
        name: 'valuesJson',
        type: 'json',
        default: '["{{ $json.message }}"]',
        required: true,
        description: 'One row as JSON array, e.g. ["a","b"]',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const credentialId = String(context.getNodeParameter('credentialId', 0) ?? '').trim();
    if (!credentialId) throw new Error('Google credential is required');
    if (!context.getCredentials) throw new Error('Credential resolver unavailable');

    const credential = await context.getCredentials(credentialId);
    if (credential.type !== 'googleApi') throw new Error('Expected googleApi credential');

    const output = [];
    for (let index = 0; index < items.length; index++) {
      const spreadsheetId = String(context.getNodeParameter('spreadsheetId', index) ?? '').trim();
      const range = String(context.getNodeParameter('range', index) ?? 'Sheet1!A:Z').trim();
      const rawValues = context.getNodeParameter('valuesJson', index);
      if (!spreadsheetId) throw new Error('Spreadsheet ID is required');

      let values: unknown[];
      if (Array.isArray(rawValues)) {
        values = rawValues;
      } else {
        values = JSON.parse(String(rawValues ?? '[]')) as unknown[];
      }
      if (!Array.isArray(values)) throw new Error('valuesJson must be a JSON array');

      const url = new URL(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:append`,
      );
      url.searchParams.set('valueInputOption', 'USER_ENTERED');

      const response = await httpFetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${credential.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: [values] }),
      });
      const body = (await response.json()) as Record<string, unknown>;
      if (!response.ok) {
        throw new Error(`Google Sheets append failed (${response.status}): ${JSON.stringify(body)}`);
      }

      output.push(mergeItemJson(items[index], { sheetsOk: true, sheetsResult: body }));
    }

    return [output];
  },
};
