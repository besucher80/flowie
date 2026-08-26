import type { ICredentialData, INodeType } from '@n8n-rebuild/shared';
import { httpFetch, createBinaryData, mergeItemJson, setItemBinary } from '@n8n-rebuild/shared';

function parseFileNameFromUrl(url: string): string | undefined {
  try {
    const pathname = new URL(url).pathname;
    const fileName = pathname.split('/').pop();
    return fileName || undefined;
  } catch {
    return undefined;
  }
}

function parseHeadersJson(raw: unknown): Record<string, string> {
  if (raw == null || raw === '') return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return Object.fromEntries(
      Object.entries(raw as Record<string, unknown>).map(([k, v]) => [k, String(v)]),
    );
  }
  const text = String(raw).trim();
  if (!text) return {};
  const parsed = JSON.parse(text) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('headersJson must be a JSON object');
  }
  return Object.fromEntries(
    Object.entries(parsed as Record<string, unknown>).map(([k, v]) => [k, String(v)]),
  );
}

function serializeBody(raw: unknown): string | undefined {
  if (raw == null) return undefined;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return JSON.stringify(raw);
}

async function applyCredentialAuth(
  credentialId: string,
  url: string,
  headers: Record<string, string>,
  getCredentials: NonNullable<Parameters<INodeType['execute']>[0]['getCredentials']>,
): Promise<string> {
  const credential = await getCredentials(credentialId);

  switch (credential.type) {
    case 'httpHeaderAuth':
      headers[credential.name] = credential.value;
      return url;
    case 'httpBasicAuth': {
      const encoded = Buffer.from(`${credential.user}:${credential.password}`).toString('base64');
      headers.Authorization = `Basic ${encoded}`;
      return url;
    }
    case 'apiKey': {
      if (credential.location === 'header') {
        headers[credential.key] = credential.value;
        return url;
      }
      const parsed = new URL(url);
      parsed.searchParams.set(credential.key, credential.value);
      return parsed.toString();
    }
    default: {
      throw new Error(
        `Credential type "${(credential as ICredentialData).type}" is not supported by HTTP Request`,
      );
    }
  }
}

export const httpRequest: INodeType = {
  description: {
    displayName: 'HTTP Request',
    name: 'httpRequest',
    group: ['transform'],
    description: 'Make an HTTP request (URL supports {{ $json.field }} expressions)',
    version: 1,
    defaults: { name: 'HTTP Request' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Method',
        name: 'method',
        type: 'string',
        default: 'GET',
      },
      {
        displayName: 'URL',
        name: 'url',
        type: 'string',
        default: 'https://httpbin.org/get?item={{ $json.id }}',
        required: true,
        description: 'Supports expressions, e.g. https://api.example.com/{{ $json.id }}',
      },
      {
        displayName: 'JSON Body',
        name: 'jsonBody',
        type: 'json',
        default: '',
        description: 'Optional request body (string or JSON). Used for POST/PUT/PATCH.',
      },
      {
        displayName: 'Headers (JSON)',
        name: 'headersJson',
        type: 'json',
        default: '{}',
        description: 'Additional headers as JSON object, e.g. {"Accept":"application/json"}',
      },
      {
        displayName: 'Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['httpHeaderAuth', 'httpBasicAuth', 'apiKey'],
        default: '',
        description: 'Optional credential for authentication (no secrets stored in workflow)',
      },
      {
        displayName: 'Response Format',
        name: 'responseFormat',
        type: 'string',
        default: 'json',
        description: 'json | text | binary',
      },
      {
        displayName: 'Binary Property Name',
        name: 'binaryPropertyName',
        type: 'string',
        default: 'data',
        description: 'Name of the binary field when response format is binary',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();

    const output = await Promise.all(
      items.map(async (item, index) => {
        const method = String(context.getNodeParameter('method', index) ?? 'GET').toUpperCase();
        let url = String(context.getNodeParameter('url', index) ?? '');
        const responseFormat = String(context.getNodeParameter('responseFormat', index) ?? 'json');
        const binaryPropertyName = String(
          context.getNodeParameter('binaryPropertyName', index) ?? 'data',
        );
        const credentialId = String(context.getNodeParameter('credentialId', index) ?? '').trim();
        const bodyText = serializeBody(context.getNodeParameter('jsonBody', index));
        const extraHeaders = parseHeadersJson(context.getNodeParameter('headersJson', index));

        if (!url) {
          throw new Error('URL is required');
        }

        const headers: Record<string, string> = { ...extraHeaders };

        if (credentialId) {
          if (!context.getCredentials) {
            throw new Error('Credential resolver is not available in this execution context');
          }
          url = await applyCredentialAuth(credentialId, url, headers, context.getCredentials);
        }

        if (bodyText && !Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) {
          headers['Content-Type'] = 'application/json';
        }

        const response = await httpFetch(url, {
          method,
          headers: Object.keys(headers).length > 0 ? headers : undefined,
          body: bodyText && method !== 'GET' && method !== 'HEAD' ? bodyText : undefined,
        });
        const contentType = response.headers.get('content-type') ?? 'application/octet-stream';

        if (responseFormat === 'binary') {
          const buffer = Buffer.from(await response.arrayBuffer());
          const binary = createBinaryData(buffer, {
            mimeType: contentType.split(';')[0]?.trim(),
            fileName: parseFileNameFromUrl(url),
          });

          return setItemBinary(
            mergeItemJson(item, {
              requestUrl: url,
              statusCode: response.status,
              statusText: response.statusText,
              binaryProperty: binaryPropertyName,
            }),
            binaryPropertyName,
            binary,
          );
        }

        const body = contentType.includes('application/json')
          ? await response.json()
          : await response.text();

        return mergeItemJson(item, {
          requestUrl: url,
          statusCode: response.status,
          statusText: response.statusText,
          body,
        });
      }),
    );

    return [output];
  },
};
