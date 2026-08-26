import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { ATTR_SERVICE_NAME } from '@opentelemetry/semantic-conventions';
import { trace, SpanStatusCode, type Span, type Tracer } from '@opentelemetry/api';

let sdk: NodeSDK | null = null;
let started = false;

export function isOtelEnabled(): boolean {
  return process.env.OTEL_ENABLED === 'true';
}

export async function startOpenTelemetry(): Promise<void> {
  if (started || !isOtelEnabled()) return;

  const endpoint =
    process.env.OTEL_EXPORTER_OTLP_ENDPOINT ?? 'http://localhost:4318/v1/traces';
  const serviceName = process.env.OTEL_SERVICE_NAME ?? 'n8n-rebuild-api';

  sdk = new NodeSDK({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: serviceName,
    }),
    traceExporter: new OTLPTraceExporter({ url: endpoint }),
    instrumentations: [
      getNodeAutoInstrumentations({
        '@opentelemetry/instrumentation-fs': { enabled: false },
      }),
    ],
  });

  await sdk.start();
  started = true;
  console.log(`OpenTelemetry enabled → ${endpoint} (service: ${serviceName})`);
}

export async function shutdownOpenTelemetry(): Promise<void> {
  if (!sdk) return;
  await sdk.shutdown();
  sdk = null;
  started = false;
}

export function getTracer(name = 'n8n-rebuild'): Tracer {
  return trace.getTracer(name);
}

export async function withSpan<T>(
  name: string,
  attributes: Record<string, string | number | boolean | undefined>,
  fn: (span: Span) => Promise<T>,
): Promise<T> {
  if (!isOtelEnabled()) {
    return fn(trace.getActiveSpan() ?? ({ setAttribute() {}, recordException() {}, setStatus() {} } as unknown as Span));
  }

  return getTracer().startActiveSpan(name, async (span) => {
    for (const [key, value] of Object.entries(attributes)) {
      if (value !== undefined) span.setAttribute(key, value);
    }
    try {
      const result = await fn(span);
      span.setStatus({ code: SpanStatusCode.OK });
      return result;
    } catch (error) {
      span.recordException(error instanceof Error ? error : new Error(String(error)));
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: error instanceof Error ? error.message : String(error),
      });
      throw error;
    } finally {
      span.end();
    }
  });
}
