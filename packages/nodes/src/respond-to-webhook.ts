import type { INodeType } from '@n8n-rebuild/shared';

function parseBody(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw ?? null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    return raw;
  }
}

function parseHeaders(raw: unknown): Record<string, string> | undefined {
  if (!raw) return undefined;
  if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) {
    return Object.fromEntries(
      Object.entries(raw as Record<string, unknown>).map(([k, v]) => [k, String(v)]),
    );
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      return Object.fromEntries(Object.entries(parsed).map(([k, v]) => [k, String(v)]));
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export const respondToWebhook: INodeType = {
  description: {
    displayName: 'Respond to Webhook',
    name: 'respondToWebhook',
    group: ['output'],
    description: 'Send a custom HTTP response for the incoming webhook request',
    version: 1,
    defaults: { name: 'Respond to Webhook' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Status Code',
        name: 'statusCode',
        type: 'number',
        default: 200,
        description: 'HTTP status code to return',
      },
      {
        displayName: 'Response Body (JSON or text)',
        name: 'responseBody',
        type: 'json',
        default: '{"ok": true, "data": "{{ $json.body }}"}',
        description: 'Body sent to the webhook caller. Supports expressions.',
      },
      {
        displayName: 'Response Headers (JSON)',
        name: 'responseHeaders',
        type: 'json',
        default: '{}',
        description: 'Optional response headers as JSON object',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const statusCode = Number(context.getNodeParameter('statusCode', 0) ?? 200);
    const body = parseBody(context.getNodeParameter('responseBody', 0));
    const headers = parseHeaders(context.getNodeParameter('responseHeaders', 0));

    if (context.sendWebhookResponse) {
      context.sendWebhookResponse({
        statusCode: Number.isFinite(statusCode) ? statusCode : 200,
        body,
        headers,
      });
    }

    return [items];
  },
};
