import { AsyncLocalStorage } from 'node:async_hooks';

export interface OutboundHttpCall {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: string;
}

export interface HttpInterceptResult {
  status: number;
  headers?: Record<string, string>;
  json?: unknown;
  text?: string;
  latencyMs?: number;
}

export type HttpInterceptFn = (
  request: OutboundHttpCall,
) => HttpInterceptResult | null | Promise<HttpInterceptResult | null>;

export interface HttpRuntime {
  intercept?: HttpInterceptFn;
  /** When true, unmatched requests throw instead of hitting the network */
  strict?: boolean;
  outbound: OutboundHttpCall[];
}

const httpAls = new AsyncLocalStorage<HttpRuntime>();

export function runWithHttpRuntime<T>(runtime: HttpRuntime, fn: () => Promise<T>): Promise<T> {
  return httpAls.run(runtime, fn);
}

export function getHttpRuntime(): HttpRuntime | undefined {
  return httpAls.getStore();
}

function headersToRecord(headers?: HeadersInit): Record<string, string> {
  if (!headers) return {};
  if (headers instanceof Headers) {
    return Object.fromEntries(headers.entries());
  }
  if (Array.isArray(headers)) {
    return Object.fromEntries(headers.map(([k, v]) => [k, String(v)]));
  }
  return Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k, String(v)]),
  );
}

function normalizeRequest(input: RequestInfo | URL, init?: RequestInit): OutboundHttpCall {
  let url: string;
  let method = (init?.method ?? 'GET').toUpperCase();
  let headers = headersToRecord(init?.headers);
  let body: string | undefined;

  if (typeof input === 'string' || input instanceof URL) {
    url = String(input);
  } else {
    url = input.url;
    method = (init?.method ?? input.method ?? 'GET').toUpperCase();
    headers = { ...headersToRecord(input.headers), ...headers };
  }

  if (typeof init?.body === 'string') {
    body = init.body;
  } else if (init?.body != null) {
    body = String(init.body);
  }

  return { method, url, headers, body };
}

function redactHeaders(headers: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (/authorization|api[-_]?key|token|secret|password/i.test(key)) {
      out[key] = '[redacted]';
    } else {
      out[key] = value;
    }
  }
  return out;
}

/** Drop-in fetch wrapper: records outbound calls and applies test intercepts when a runtime is active. */
export async function httpFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const runtime = httpAls.getStore();
  const request = normalizeRequest(input, init);

  if (runtime) {
    runtime.outbound.push({
      ...request,
      headers: redactHeaders(request.headers),
    });

    if (runtime.intercept) {
      const mocked = await runtime.intercept(request);
      if (mocked) {
        if (mocked.latencyMs && mocked.latencyMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, mocked.latencyMs));
        }
        const body =
          mocked.status === 204 || mocked.status === 205
            ? null
            : mocked.json !== undefined
              ? JSON.stringify(mocked.json)
              : (mocked.text ?? '');
        const headers: Record<string, string> = { ...(mocked.headers ?? {}) };
        if (
          mocked.json !== undefined &&
          mocked.status !== 204 &&
          mocked.status !== 205 &&
          !Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')
        ) {
          headers['Content-Type'] = 'application/json';
        }
        return new Response(body, { status: mocked.status, headers });
      }
    }

    if (runtime.strict) {
      throw new Error(`Unmocked HTTP request in test mode: ${request.method} ${request.url}`);
    }
  }

  return fetch(input, init);
}

/** Intercept used by editor Dry-Run: every outbound HTTP gets a harmless 200 mock. */
export function createDryRunIntercept(): HttpInterceptFn {
  return (request) => ({
    status: 200,
    json: {
      dryRun: true,
      mocked: true,
      method: request.method,
      url: request.url,
    },
  });
}
