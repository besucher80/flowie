# n8n-rebuild

Lernprojekt: n8n-inspirierte Workflow-Automation (Fastify · Drizzle · PostgreSQL · Redis/BullMQ · Vue 3 · optional Keycloak).

## Quickstart

```bash
docker compose up -d
pnpm install
pnpm db:push
pnpm dev
```

- Editor: http://localhost:5173  
- API: http://localhost:3000  

Optional profiles: `auth` (Keycloak), `secrets` (Vault), `storage` (MinIO), `otel` (Collector + Jaeger).

## Workflow tests (USP)

File-basierte Suites mit HTTP-Intercept *unter* dem Node — inkl. „API gibt 500“ in CI, ohne echte SaaS-Calls.

```bash
pnpm test:workflows                 # alle Suites
pnpm test:workflow webhook-to-slack # eine Suite
pnpm test:workflow:record -- --slug my-case --workflow templates/webhook-to-slack.json --execution path/to/execution.json
```

Suites liegen unter `tests/workflows/<slug>/` (`suite.yaml` + `cases/*.json`). JUnit: `tests/results/`.

Im Editor: **Tests**-Tab (Liste/Run) und Executions → **Save as test case**.

## Dry-run

Im Bottom-Drawer **Dry-run** aktivieren, dann **Dry-run workflow**. Alle ausgehenden HTTP-Calls werden mit `{ dryRun: true }` gemockt (`httpStrict`) — kein Slack/Stripe/Netzwerk.

API: `POST /workflows/:id/execute` mit `{ "dryRun": true }`.

Hinweis: Dry-run gilt für HTTP (`httpFetch`). Direkte DB/SDK-Nodes sind davon nicht abgedeckt.

## OpenTelemetry

```bash
docker compose --profile otel up -d
# .env:
OTEL_ENABLED=true
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318/v1/traces
pnpm dev
```

Jaeger UI: http://localhost:16686 — Spans u. a. `workflow.execute` (Status, Dry-run, Outbound-Count).

## Packages

```text
packages/shared          Types, Expressions, httpFetch
packages/nodes           Node-Plugins
packages/engine          Runner
packages/api             Fastify API
packages/editor          Vue Editor
packages/workflow-test   Suite CLI / Record / Assertions
```

Siehe [ROADMAP.md](./ROADMAP.md) für Phasenstatus.

Sales-Templates (Batch 8.5): Kategorie **Sales** im Templates-Dialog — Lead → CRM/Notify-Flows, inspiriert von der [n8n Sales-Kategorie](https://n8n.io/workflows/categories/sales/).
