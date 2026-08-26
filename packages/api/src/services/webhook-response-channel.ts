export interface WebhookHttpResponse {
  statusCode: number;
  body: unknown;
  headers?: Record<string, string>;
}

interface PendingWebhookResponse {
  resolve: (response: WebhookHttpResponse) => void;
  reject: (error: Error) => void;
  settled: boolean;
}

const pending = new Map<string, PendingWebhookResponse>();

export function createWebhookResponseChannel(token: string): Promise<WebhookHttpResponse> {
  return new Promise<WebhookHttpResponse>((resolve, reject) => {
    pending.set(token, {
      resolve: (response) => {
        const entry = pending.get(token);
        if (!entry || entry.settled) return;
        entry.settled = true;
        pending.delete(token);
        resolve(response);
      },
      reject: (error) => {
        const entry = pending.get(token);
        if (!entry || entry.settled) return;
        entry.settled = true;
        pending.delete(token);
        reject(error);
      },
      settled: false,
    });
  });
}

export function sendWebhookResponse(token: string, response: WebhookHttpResponse): void {
  const entry = pending.get(token);
  if (!entry || entry.settled) return;
  entry.resolve(response);
}

export function cancelWebhookResponse(token: string, reason: string): void {
  const entry = pending.get(token);
  if (!entry || entry.settled) return;
  entry.reject(new Error(reason));
}

export function hasPendingWebhookResponse(token: string): boolean {
  return pending.has(token);
}
