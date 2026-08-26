import type { HttpInterceptFn, HttpInterceptResult, OutboundHttpCall } from '@n8n-rebuild/shared';
import type { SuiteHttpMatch, SuiteIntercept } from './types.js';

export function matchesHttp(request: OutboundHttpCall, match: SuiteHttpMatch): boolean {
  if (match.method && request.method.toUpperCase() !== match.method.toUpperCase()) {
    return false;
  }
  if (match.urlEquals && request.url !== match.urlEquals) {
    return false;
  }
  if (match.urlContains && !request.url.includes(match.urlContains)) {
    return false;
  }
  return true;
}

export function createInterceptFn(intercepts: SuiteIntercept[]): HttpInterceptFn {
  return (request): HttpInterceptResult | null => {
    for (const rule of intercepts) {
      if (!matchesHttp(request, rule.match)) continue;
      return {
        status: rule.response.status,
        headers: rule.response.headers,
        json: rule.response.json,
        text: rule.response.text,
        latencyMs: rule.response.latencyMs,
      };
    }
    return null;
  };
}
