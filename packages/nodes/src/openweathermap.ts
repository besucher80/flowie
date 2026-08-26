import type { INodeType } from '@n8n-rebuild/shared';
import { httpFetch, mergeItemJson } from '@n8n-rebuild/shared';

export const openWeatherMapNode: INodeType = {
  description: {
    displayName: 'OpenWeatherMap',
    name: 'openWeatherMap',
    group: ['transform'],
    description: 'Fetch current weather for a city',
    version: 1,
    defaults: { name: 'OpenWeatherMap' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['openWeatherApi'],
        default: '',
        required: true,
      },
      {
        displayName: 'City',
        name: 'city',
        type: 'string',
        default: 'Berlin',
        required: true,
        description: 'City name, e.g. Berlin or London,UK',
      },
      {
        displayName: 'Units',
        name: 'units',
        type: 'string',
        default: 'metric',
        description: 'metric | imperial | standard',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const credentialId = String(context.getNodeParameter('credentialId', 0) ?? '').trim();
    if (!credentialId) throw new Error('OpenWeatherMap credential is required');
    if (!context.getCredentials) throw new Error('Credential resolver unavailable');

    const credential = await context.getCredentials(credentialId);
    if (credential.type !== 'openWeatherApi') {
      throw new Error('Expected openWeatherApi credential');
    }

    const output = [];
    for (let index = 0; index < items.length; index++) {
      const city = String(context.getNodeParameter('city', index) ?? '').trim();
      const units = String(context.getNodeParameter('units', index) ?? 'metric');
      if (!city) throw new Error('City is required');

      const url = new URL('https://api.openweathermap.org/data/2.5/weather');
      url.searchParams.set('q', city);
      url.searchParams.set('appid', credential.apiKey);
      url.searchParams.set('units', units);

      const response = await httpFetch(url);
      const body = (await response.json()) as Record<string, unknown>;
      if (!response.ok) {
        throw new Error(`OpenWeatherMap failed (${response.status}): ${JSON.stringify(body)}`);
      }

      output.push(
        mergeItemJson(items[index], {
          weather: body,
          weatherCity: city,
        }),
      );
    }

    return [output];
  },
};
