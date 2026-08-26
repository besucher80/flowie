# n8n-rebuild — Roadmap

Lernprojekt: n8n-inspirierte Workflow-Automation mit ausgewählten **Enterprise-Konzepten** (kein 1:1-Klon des proprietären n8n Enterprise-Codes).

**Stack:** pnpm Monorepo · Fastify + Drizzle + PostgreSQL · Redis/BullMQ · Vue 3 + Vue Flow · Keycloak (optional)

---

## Legende

| Symbol | Bedeutung |
|--------|-----------|
| ✅ | Erledigt |
| 🟡 | Begonnen / teilweise |
| ⬜ | Geplant |
| ➖ | Bewusst out of scope |

---

## Übersicht

```text
Phase 1  Core Engine & Editor          ✅
Phase 2  Workflow-Features              ✅
Phase 3  Enterprise Security (Basis)    ✅
Phase 4  Credentials & Secrets           ✅
Phase 5  Git Sync & Environments         ⬜
Phase 6  Governance & Ops               ✅
Phase 7  Integrations (Batches à ~10)    ✅ Batch 1–4
Phase 8  Workflow Templates (Batches à ~10) ✅ 8.0–8.25
Phase 9  Workflow Test Harness (USP)     ✅ 9.1–9.4
         ─────────────────────────────────
         n8n Enterprise (vollständig)    ➖ ~50–55 % der Themen anvisiert
         Phase 5 Git Sync                ⬜ übersprungen vorerst
```

---

## Phase 1 — Core Engine & Editor ✅

| Feature | Status |
|---------|--------|
| Vue-Flow-Canvas, Drag & Drop, Node-Detail-Panel | ✅ |
| Nodes: Manual Trigger, Set, HTTP Request, Log Output | ✅ |
| Execution Engine (sequentiell + Graph-Traversal) | ✅ |
| PostgreSQL-Persistenz (Workflows, Executions) | ✅ |
| API + Editor (Dev: `:3000` / `:5173`) | ✅ |

---

## Phase 2 — Workflow-Features ✅

| Feature | Status |
|---------|--------|
| If / Switch (Branching via `sourceHandle`) | ✅ |
| Webhook Trigger (`GET/POST /webhook/:path`) | ✅ |
| Cron Trigger (node-cron) | ✅ |
| BullMQ Queue-Mode | ✅ |
| Expression Engine (`{{ $json }}`, `$itemIndex`, inline) | ✅ |
| Error Handling: Retry, `continueOnFail`, Error-Branch | ✅ |
| Error Workflow, Fail-Node, Error-Trigger-Node | ✅ |
| Binary Data: `IBinaryData`, Convert/Extract, HTTP binary, `$binary` | ✅ |

**Nodes (16):** Manual Trigger, Webhook Trigger, Cron Trigger, Set, HTTP Request, If, Switch, Log Output, Fail, Error Trigger, Convert to Binary, Extract from Binary, Execute Workflow, Wait

---

## Phase 3 — Enterprise Security (Basis) ✅

| Feature | Status | Anmerkung |
|---------|--------|-----------|
| Keycloak / OIDC (`docker compose --profile auth`) | ✅ | Realm-Import unter `docker/keycloak/` |
| JWT-Validierung (JWKS via `jose`) | ✅ | `AUTH_ENABLED=true/false` |
| RBAC: admin / editor / viewer | ✅ | Owner-basiert auf Workflows |
| Editor: Login, Token auf API-Calls | ✅ | keycloak-js |
| External Secrets (Vault / AWS / Azure) | ✅ Vault (Phase 4.2) · AWS/Azure ➖ |
| Git Sync | ⬜ | Phase 5 (übersprungen vorerst) |
| MinIO / S3 (externes Binary Storage) | ✅ | Phase 4.3 |

### Phase-3-Nacharbeit (Polish) ✅

| Task | Status |
|------|--------|
| Viewer-UI: New/Save/Run ausblenden | ✅ |
| Klarere Fehlermeldung wenn API nicht erreichbar | ✅ |
| Migration alter Workflows (`owner_id = null` → Admin-only) dokumentieren | ✅ |

### Legacy-Workflows (`owner_id = null`)

Workflows, die vor `AUTH_ENABLED=true` angelegt wurden, haben oft `owner_id = null`.

| Rolle | Workflows (`owner_id = null`) | Credentials (`owner_id = null`) |
|-------|------------------------------|----------------------------------|
| **Admin** | Lesen + Schreiben | Lesen + Schreiben |
| **Editor** | Kein Zugriff | Lesen + Schreiben |
| **Viewer** | Kein Zugriff | Lesen (nutzen in Nodes) |

**Migration** — Owner zuweisen (Admin-User-ID aus `users`-Tabelle):

```sql
UPDATE workflows SET owner_id = '<admin-uuid>' WHERE owner_id IS NULL;
UPDATE credentials SET owner_id = '<editor-uuid>' WHERE owner_id IS NULL;
```

---

## Phase 4 — Credentials & Secrets ✅

**Ziel:** Sensible Werte zentral, verschlüsselt und RBAC-geschützt verwalten — Grundlage für echte Integrationen.

### 4.1 Credentials-System ✅

| Task | Status |
|------|--------|
| DB-Schema `credentials` | ✅ |
| Verschlüsselung AES-256-GCM (`CREDENTIALS_ENCRYPTION_KEY`) | ✅ |
| API CRUD `/credentials` mit RBAC | ✅ |
| Credential-Typen: `httpHeaderAuth`, `httpBasicAuth`, `apiKey` | ✅ |
| Editor: Credentials-Panel, Create/Delete | ✅ |
| HTTP Request: Credential-Dropdown + Runtime-Injection | ✅ |
| Credential Edit (Secrets rotieren) | ✅ |

### 4.2 External Secrets ✅

| Task | Status |
|------|--------|
| Vault-Provider (HashiCorp KV v2) | ✅ |
| Docker Compose `--profile secrets` | ✅ |
| Fallback lokale Verschlüsselung | ✅ |
| Config `EXTERNAL_SECRETS_PROVIDER=local\|vault` | ✅ |

### 4.3 Externes Binary Storage ✅

| Task | Status |
|------|--------|
| MinIO in Docker Compose (`--profile storage`) | ✅ |
| Binary-Mode `inline` (default) vs. `s3` | ✅ |
| Engine: Große Binaries in MinIO statt JSONB/Inline | ✅ |
| API `GET /binary/config` | ✅ |

**Akzeptanzkriterien Phase 4:**
- HTTP Request kann Credential referenzieren, Klartext nie in Workflow-JSON
- Secret-Rotation über Vault ohne Workflow-Änderung (optional)
- Binary > 1 MB landet in MinIO

---

## Phase 5 — Git Sync & Environments ⬜

**Ziel:** Workflows versionieren und zwischen Umgebungen promoten — typisches Enterprise-Deployment-Muster.

### 5.1 Git Sync

| Task | Beschreibung |
|------|--------------|
| Export | Workflow → JSON/YAML unter `workflows/` im Repo |
| Import | Pull aus Git → Upsert in DB |
| CLI / API | `POST /workflows/:id/push`, `POST /workflows/pull` |
| Konflikte | Last-write-wins oder manueller Merge-Hinweis |

### 5.2 Environments

| Task | Beschreibung |
|------|--------------|
| Env-Konzept | `development` · `staging` · `production` |
| Workflow-Varianten | Gleiche ID, unterschiedliche Credential-Mappings pro Env |
| Config | `.env.development` / `.env.production` Overrides |
| Editor | Env-Switcher in der Toolbar |

### 5.3 Deployment-Hooks (optional)

| Task | Beschreibung |
|------|--------------|
| Webhook on save | CI-Trigger bei Git-Push |
| Read-only Prod | Viewer-Rolle + gesperrter Editor in Production |

**Akzeptanzkriterien Phase 5:**
- Workflow lässt sich als Datei committen und auf zweiter Instanz importieren
- Staging nutzt andere Credentials als Production ohne Workflow-Duplikat

---

## Phase 6 — Governance & Ops ✅

**Ziel:** Multi-User-Betrieb mit Nachvollziehbarkeit und besserer Observability.

### 6.0 Schema & Migration ✅

| Task | Status |
|------|--------|
| Tabellen `projects`, `project_members`, `audit_events`, `workflow_snapshots` | ✅ |
| `workflows.project_id` (FK, nullable) | ✅ |
| Schema-Reihenfolge korrigiert | ✅ |
| `pnpm db:push` | ✅ |

### 6.1 Projects & Folders ✅

| Task | Status |
|------|--------|
| DB: `projects`, `project_members`, `workflows.project_id` | ✅ |
| Project-RBAC (owner / editor / viewer) überlagert Owner-RBAC | ✅ |
| API CRUD `/projects`, Members, Workflows pro Projekt | ✅ |
| Editor: Project-Sidebar, Filter, Create/Rename/Delete | ✅ |
| Default Project bei Auth-off / Admin | ✅ |

### 6.2 Audit Log ✅

| Task | Status |
|------|--------|
| Events: workflow CRUD/execute, credential CRUD/access | ✅ |
| Storage: Tabelle `audit_events` | ✅ |
| Request-ID (`x-request-id`) pro HTTP-Request | ✅ |
| API `GET /audit?from=&to=&user=` (Admin only) | ✅ |
| `auth.login` | ➖ | Bewusst nicht pro Request (würde spam erzeugen) |

### 6.3 Observability ✅

| Task | Status |
|------|--------|
| Structured Logging (Pino JSON + Request-ID im Child-Logger) | ✅ |
| Execution-Log-Events als JSON | ✅ |
| Optional Log Streaming via `EXECUTION_LOG_WEBHOOK_URL` | ✅ |
| OpenTelemetry | ✅ | `OTEL_ENABLED=true` + `docker compose --profile otel` (Collector → Jaeger UI :16686) |

### 6.4 Workflow-Erweiterungen ✅

| Task | Status |
|------|--------|
| Sub-Workflows: Execute Workflow Node | ✅ |
| Workflow History: Snapshots bei Save + Restore-UI | ✅ |
| Wait-Node (bis 5 Min, Redis Wait-Marker / Delayed Queue) | ✅ |

**Akzeptanzkriterien Phase 6:**
- Admin sieht wer wann welchen Workflow geändert hat
- Zwei Teams arbeiten in getrennten Projekten ohne gegenseitigen Zugriff

---

## Phase 7 — Integrations (kuratiert, Batches à ~10) ⬜

**Ziel:** Ausgewählte Integrationen à la [n8n Integrations](https://n8n.io/integrations/) — **nicht** den Marketplace (2000+).  
Pro Batch: Credential-Typen (wo nötig) → Node + Registry → kurzer Editor-Smoke-Test.  
Nächsten Batch erst starten, wenn der aktuelle ✅ ist.

**Prinzipien**
- Zuerst Core/Data, dann HTTP/Webhook-APIs, dann SaaS, optional AI light
- Wenige Operationen pro Node (Lernwert vor Feature-Parität)
- Viele SaaS-Fälle bleiben mit HTTP Request + Credential lösbar; eigene Nodes nur wo UX klar besser ist

**Bereits vorhanden (nicht erneut zählen):** Manual/Webhook/Cron/Error Trigger, Set, HTTP Request, If, Switch, Log, Fail, Binary Convert/Extract, Execute Workflow, Wait, Code, Postgres, Slack Webhook

### 7.1 Batch 1 — Core & Data ✅

Ergänzt „Merge, loop, filter“ und Debug-Bausteine:

| # | Node | Status |
|---|------|--------|
| 1 | Code (JS) Sandbox (`vm`, 3s timeout) | ✅ |
| 2 | Respond to Webhook (+ Deferred HTTP Response) | ✅ |
| 3 | Merge (append / combine / chooseBranch, wait-for-parents) | ✅ |
| 4 | Split Out (Item Lists) | ✅ |
| 5 | Aggregate | ✅ |
| 6 | Remove Duplicates | ✅ |
| 7 | Filter | ✅ |
| 8 | No Op | ✅ |
| 9 | DateTime | ✅ |
| 10 | HTML / Markdown (einfach) | ✅ |

**Engine/API (Batch 1):**
- `getInputData(inputIndex?)` + Multi-Input-Wait für Merge
- Webhook-Response-Channel (`webhookResponseToken`) für Custom HTTP Responses

### 7.2 Batch 2 — Popular APIs ✅

| # | Node | Status |
|---|------|--------|
| 1 | Slack (Webhook + `chat.postMessage`) | ✅ Node `slack` |
| 2 | Discord Webhook | ✅ |
| 3 | Telegram (`sendMessage`) | ✅ |
| 4 | Send Email (SMTP) | ✅ |
| 5 | Postgres (Query + Credential) | ✅ |
| 6 | MySQL (Query) | ✅ |
| 7 | Redis (get/set) | ✅ |
| 8 | GitHub (Issue / Comment) | ✅ |
| 9 | OpenWeatherMap | ✅ |
| 10 | Webhook + Respond Hinweis | ✅ |

**Credentials (Batch 2):** `smtp`, `telegramApi`, `githubApi`, `slackApi`, `openWeatherApi`, `postgres`, `mysql`, `redis`

### 7.3 Batch 3 — Productivity ✅

| # | Node | Status |
|---|------|--------|
| 1 | Google Sheets | ✅ |
| 2 | Notion | ✅ |
| 3 | Airtable | ✅ |
| 4 | Trello | ✅ |
| 5 | HubSpot (Contacts) | ✅ |
| 6 | Stripe (list charges) | ✅ |
| 7 | Twilio (SMS) | ✅ |
| 8 | SendGrid | ✅ |
| 9 | Jira (Create Issue) | ✅ |
| 10 | Nextcloud (WebDAV Upload) | ✅ |

**Credentials (Batch 3):** `googleApi`, `notionApi`, `airtableApi`, `trelloApi`, `hubspotApi`, `stripeApi`, `twilioApi`, `sendGridApi`, `jiraApi` (`email:apiToken`), `nextcloudApi`

### 7.4 Batch 4 — AI light (optional) ✅

Kein volles LangChain / Agent-Orchestrierung — bewusst schmal:

| # | Node | Status |
|---|------|--------|
| 1 | OpenAI Chat | ✅ |
| 2 | Anthropic Chat | ✅ |
| 3 | Google Gemini Chat | ✅ |
| 4 | HTTP + JSON Schema helper | ✅ `jsonSchema` |
| 5 | Simple Memory (in-workflow) | ✅ |
| 6 | Text Splitter | ✅ |
| 7 | Embeddings (OpenAI) | ✅ |
| 8 | Vector upsert/query (in-memory cosine) | ✅ |

**Credentials (Batch 4):** `openaiApi`, `anthropicApi`, `geminiApi`

**Akzeptanzkriterien pro Batch**
- Nodes erscheinen in Palette + Registry
- Mindestens ein Demo-Workflow oder manuelle Smoke-Runs dokumentiert
- Credentials nur wo nötig; Secrets nie im Workflow-JSON plaintext

---

## Phase 8 — Workflow Templates (kuratiert, Batches à ~10) ✅

**Inspiration:** [n8n.io/workflows](https://n8n.io/workflows/) · [Sales](https://n8n.io/workflows/categories/sales/) — **nicht** 1:1 klonen.
**Ziel:** Importierbare Demo-Workflows (JSON) + optional „Templates“-UI im Editor, die mit *unseren* Nodes laufen.

**Prinzipien**
- Jeder Template nutzt nur Nodes, die in Phase 7 (aktuell/geplant) existieren — sonst zuerst den fehlenden Node nachziehen oder Template mit HTTP Request approximieren
- Secrets nur als Credential-IDs / Platzhalter, nie echte Tokens im JSON
- Pro Batch: Template-Dateien unter `templates/` (oder `packages/api/src/templates/`) + Seed/Import-API oder „Create from template“ im Editor
- Nächsten Batch erst starten, wenn der aktuelle ✅ ist

### 8.0 Template-Infrastruktur ✅

| Task | Status |
|------|--------|
| Ordner `templates/*.json` (Workflow-DTO-kompatibel) | ✅ |
| API `GET /templates`, `GET /templates/:id`, `POST /workflows/from-template/:id` | ✅ |
| Editor: Templates-Dialog (Liste + Create) | ✅ |
| README mit Credential-Voraussetzungen pro Template | ✅ |

### 8.1 Batch 1 — Getting Started (mit heutigen Nodes) ✅

Klassiker / Lernpfad:

| # | Template | Nodes (Kern) | Status |
|---|----------|--------------|--------|
| 1 | Hello World (Manual → Set → Log) | manual, set, log | ✅ |
| 2 | Webhook Echo + Respond | webhook, set, respondToWebhook | ✅ |
| 3 | Cron Heartbeat | cron, set, log | ✅ |
| 4 | HTTP Bin Request | manual, httpRequest, log | ✅ |
| 5 | If Branch Demo | manual, set, if, log | ✅ |
| 6 | Switch Router | manual, set, switch, log | ✅ |
| 7 | Merge Two Branches | manual, set×2, merge, log | ✅ |
| 8 | Filter + Aggregate | manual, set, splitOut, filter, aggregate | ✅ |
| 9 | Code Transform | manual, set, code, log | ✅ |
| 10 | Error Path (Fail → error output) | fail + continueOnFail | ✅ |

### 8.2 Batch 2 — Notify & Integrate ✅

Angelehnt an populäre Apps auf der Templates-Seite (Slack, Telegram, Discord, Email, GitHub, Weather):

| # | Template | Status |
|---|----------|--------|
| 1 | Webhook → Slack Webhook | ✅ |
| 2 | Cron → Discord Status Ping | ✅ |
| 3 | Manual → Telegram Message | ✅ |
| 4 | Webhook → Send Email (SMTP) | ✅ |
| 5 | Cron → OpenWeatherMap → Slack | ✅ |
| 6 | Manual → GitHub Create Issue | ✅ |
| 7 | Webhook → Postgres Insert (SQL) | ✅ |
| 8 | Cron → Redis Counter ++ | ✅ |
| 9 | Webhook → MySQL Query → Respond | ✅ |
| 10 | Multi-Notify (Slack + Discord) | ✅ |

### 8.3 Batch 3 — Ops & Data (nach Phase 7.3 Nodes) ✅

| # | Template | Abhängigkeit | Status |
|---|----------|--------------|--------|
| 1 | Form/Webhook → Sheets row | Google Sheets | ✅ |
| 2 | Notion page from Webhook | Notion | ✅ |
| 3 | Airtable sync stub | Airtable | ✅ |
| 4 | Trello card on webhook | Trello | ✅ |
| 5 | HubSpot contact upsert | HubSpot | ✅ |
| 6 | Stripe webhook → Slack | Stripe webhook + Slack | ✅ |
| 7 | Twilio SMS alert | Twilio | ✅ |
| 8 | SendGrid transactional mail | SendGrid | ✅ |
| 9 | Jira issue from webhook | Jira | ✅ |
| 10 | Nextcloud file upload | Nextcloud | ✅ |

### 8.4 Batch 4 — AI light Templates (optional, nach 7.4) ✅

| # | Template | Status |
|---|----------|--------|
| 1 | Chat-style Webhook → OpenAI → Respond | ✅ |
| 2 | Summarize text (Anthropic) | ✅ |
| 3 | Gemini Q&A stub | ✅ |
| 4 | RAG-light (Splitter → Embed → Vector query) | ✅ |
| 5 | Agent-ish: HTTP tool + LLM (ohne LangChain) | ✅ |

### 8.5 Batch 5 — Sales ✅

Inspiriert von [n8n Sales Templates](https://n8n.io/workflows/categories/sales/) — eigene kuratierte Flows (Kategorie `sales`), kein Community-JSON-Import.

| # | Template | Kern | Status |
|---|----------|------|--------|
| 1 | Lead Form → HubSpot + Slack | webhook, hubspot, slackWebhook | ✅ |
| 2 | Lead → Sheets CRM Log + Slack | webhook, googleSheets, slackWebhook | ✅ |
| 3 | Lead Tier → Hot/Cold Route | webhook, if, slackWebhook / log | ✅ |
| 4 | Deal Won → Slack + Discord | webhook, multi-notify | ✅ |
| 5 | Stripe Payment → SendGrid Thanks | webhook, sendGrid | ✅ |
| 6 | New Lead → Twilio SMS | webhook, twilio | ✅ |
| 7 | Opportunity → Airtable + Slack | webhook, airtable, slackWebhook | ✅ |
| 8 | Lead Brief → Notion Page | webhook, notion | ✅ |
| 9 | Daily Follow-up Reminder → Slack | cron, slackWebhook | ✅ |
| 10 | Opportunity → Trello Card | webhook, trello | ✅ |

### 8.6 Batch 6 — Sales (weiter) ✅

Wieder inspiriert von [n8n Sales](https://n8n.io/workflows/categories/sales/) (Lead-Automation, CRM, Follow-ups, Quotes) — kuratiert, kein Community-JSON-Import.

| # | Template | Kern | Status |
|---|----------|------|--------|
| 1 | AI Qualify Lead → Slack | webhook, openaiChat, if | ✅ |
| 2 | Follow-up Email (SMTP) | webhook, sendEmail | ✅ |
| 3 | Pipeline Stage → Switch | webhook, switch | ✅ |
| 4 | Quote Stub → Notion + Slack | webhook, notion, slackWebhook | ✅ |
| 5 | Lead Alert → Telegram | webhook, telegram | ✅ |
| 6 | Lead → Postgres Insert | webhook, postgres | ✅ |
| 7 | Lead → MySQL Insert | webhook, mysql | ✅ |
| 8 | Filter Hot Leads from List | manual, splitOut, filter | ✅ |
| 9 | Lost Deal → Slack | webhook, slackWebhook | ✅ |
| 10 | Demo Booked → Slack + SendGrid | webhook, sendGrid, slackWebhook | ✅ |

Suites: `sales-pipeline-stage-switch`, `sales-filter-hot-leads`, `sales-lost-deal-slack`, `sales-ai-qualify-lead`.

### 8.7 Batch 7 — Sales (weiter) ✅

Weiter inspiriert von [n8n Sales](https://n8n.io/workflows/categories/sales/) (Discord/Telegram-Stack, Lead-Assignment, Enrichment, AI Outreach, Handoff) — kuratiert, kein Community-JSON-Import.

| # | Template | Kern | Status |
|---|----------|------|--------|
| 1 | Lead Alert → Discord | webhook, discordWebhook | ✅ |
| 2 | Deal Handoff → Jira | webhook, jira | ✅ |
| 3 | Proposal Text → Nextcloud | webhook, nextcloud | ✅ |
| 4 | HTTP Enrich Lead → Slack | webhook, httpRequest, slackWebhook | ✅ |
| 5 | Dedupe Inbound Leads | manual, splitOut, removeDuplicates | ✅ |
| 6 | Call Notes → Anthropic → Notion | webhook, anthropicChat, notion | ✅ |
| 7 | Daily Stale-Deal Ping → Telegram | cron, telegram | ✅ |
| 8 | Lead Intake ACK → Slack + Respond | webhook, slackWebhook, respondToWebhook | ✅ |
| 9 | Region → Assign Rep (Switch) | webhook, switch | ✅ |
| 10 | Gemini Outreach Draft → SendGrid | webhook, geminiChat, sendGrid | ✅ |

Suites: `sales-region-assign-switch`, `sales-lead-intake-ack`, `sales-dedupe-inbound-leads`, `sales-discord-lead-alert`.

### 8.8 Batch 8 — Sales (weiter) ✅

Weiter inspiriert von [n8n Sales](https://n8n.io/workflows/categories/sales/) (Follow-ups, Pipeline Reports, Scoring, Dual-CRM, Payments) — kuratiert, kein Community-JSON-Import.

| # | Template | Kern | Status |
|---|----------|------|--------|
| 1 | Deal → GitHub Issue | webhook, github | ✅ |
| 2 | Lead → Redis Tally + Slack | webhook, redis, code, slackWebhook | ✅ |
| 3 | Schedule Follow-up Due Date | webhook, dateTime, sendEmail | ✅ |
| 4 | Quote Markdown → HTML → Slack | webhook, htmlMarkdown, slackWebhook | ✅ |
| 5 | Aggregate Open Deals Report | manual, splitOut, aggregate, slackWebhook | ✅ |
| 6 | Error Workflow → Slack | errorTrigger, slackWebhook | ✅ |
| 7 | Nurture Delay → Slack | webhook, wait, slackWebhook | ✅ |
| 8 | List Stripe Charges → Slack | manual, stripe, slackWebhook | ✅ |
| 9 | Code Lead Score → Route | webhook, code, if | ✅ |
| 10 | Lead → HubSpot + Sheets Dual-Write | webhook, hubspot, googleSheets | ✅ |

Suites: `sales-code-score-route`, `sales-nurture-wait-slack`, `sales-quote-markdown-html`, `sales-pipeline-aggregate-report`, `sales-error-workflow-slack`.

### 8.9 Batch 9 — IT Ops ✅

Inspiriert von [n8n IT Ops](https://n8n.io/workflows/categories/it-ops/) (Incident Response, Health Monitoring, Access Management) — kuratiert, Kategorie `it-ops`, kein Community-JSON-Import. Sales-Batches pausiert.

| # | Template | Kern | Status |
|---|----------|------|--------|
| 1 | Incident → Slack + Discord | webhook, multi-notify | ✅ |
| 2 | Cron Healthcheck → Slack on Fail | cron, httpRequest, if | ✅ |
| 3 | Access Request → Jira | webhook, jira | ✅ |
| 4 | Outage → Twilio SMS | webhook, twilio | ✅ |
| 5 | Alert Severity → Switch Routes | webhook, switch | ✅ |
| 6 | Cron Heartbeat → Redis + Slack | cron, redis, dateTime | ✅ |
| 7 | Incident → GitHub Issue | webhook, github | ✅ |
| 8 | Incident → Notion Runbook Page | webhook, notion | ✅ |
| 9 | AI Triage Incident → Slack | webhook, openaiChat | ✅ |
| 10 | Error Workflow → Telegram | errorTrigger, telegram | ✅ |

Suites: `itops-incident-slack-discord`, `itops-severity-switch`, `itops-healthcheck-http`, `itops-ai-triage-slack`.

### 8.10 Batch 10 — IT Ops (weiter) ✅

Weiter inspiriert von [n8n IT Ops](https://n8n.io/workflows/categories/it-ops/) (Maintenance, Audit Logs, Fleet Health, Deploy Hooks, Postmortems) — kuratiert, kein Community-JSON-Import.

| # | Template | Kern | Status |
|---|----------|------|--------|
| 1 | Incident → Trello Card | webhook, trello | ✅ |
| 2 | Maintenance Window → SendGrid | webhook, sendGrid | ✅ |
| 3 | Change Event → Postgres Audit | webhook, postgres | ✅ |
| 4 | Config Change → MySQL Log | webhook, mysql | ✅ |
| 5 | Asset Change → Airtable | webhook, airtable, slackWebhook | ✅ |
| 6 | Incident Notes → Nextcloud | webhook, nextcloud | ✅ |
| 7 | Postmortem Draft → Anthropic → Slack | webhook, anthropicChat | ✅ |
| 8 | Multi-Host Health Sweep | manual, splitOut, httpRequest, filter, aggregate | ✅ |
| 9 | Change → Google Sheets Log | webhook, googleSheets | ✅ |
| 10 | Deploy Hook → Slack + HTTP ACK | webhook, slackWebhook, respondToWebhook | ✅ |

Suites: `itops-deploy-notify-ack`, `itops-multi-host-health`, `itops-anthropic-postmortem`.

### 8.11 Batch 11 — IT Ops (weiter) ✅

Weiter inspiriert von [n8n IT Ops](https://n8n.io/workflows/categories/it-ops/) (Alert Noise, Retry/Heal, Paging, Env Routing, Maintenance Flags) — kuratiert, kein Community-JSON-Import.

| # | Template | Kern | Status |
|---|----------|------|--------|
| 1 | Dedupe Alert Flood | manual, splitOut, removeDuplicates | ✅ |
| 2 | Health Fail → Wait → Retry → Slack | webhook, httpRequest, wait, if | ✅ |
| 3 | Gemini Runbook Hint → Slack | webhook, geminiChat | ✅ |
| 4 | Page On-Call → SMTP | webhook, sendEmail | ✅ |
| 5 | Daily Cert Expiry Reminder → Slack | cron, slackWebhook | ✅ |
| 6 | Code Parse Alert → Route | webhook, code, if | ✅ |
| 7 | Status Update MD → HTML → Slack | webhook, htmlMarkdown | ✅ |
| 8 | Environment → Route Alerts | webhook, switch | ✅ |
| 9 | Set Maintenance Flag → Redis + Slack | webhook, redis | ✅ |
| 10 | Error Workflow → Slack | errorTrigger, slackWebhook | ✅ |

Suites: `itops-dedupe-alerts`, `itops-code-parse-alert`, `itops-env-route-switch`, `itops-retry-health-wait`.

### 8.12 Batch 12 — IT Ops (weiter) ✅

Weiter inspiriert von [n8n IT Ops](https://n8n.io/workflows/categories/it-ops/) (Thresholds, SLA, Digests, Relay, Failure Paths) — kuratiert, kein Community-JSON-Import.

| # | Template | Kern | Status |
|---|----------|------|--------|
| 1 | Daily Backup Reminder → Slack | cron, slackWebhook | ✅ |
| 2 | Metric Threshold → Slack | webhook, code, if | ✅ |
| 3 | Merge Alert + Context → Slack | manual, merge, slackWebhook | ✅ |
| 4 | Incident → Jira + Slack | webhook, jira, slackWebhook | ✅ |
| 5 | Hourly Ops Digest → Telegram | cron, telegram | ✅ |
| 6 | Filter Critical Alerts from List | manual, splitOut, filter | ✅ |
| 7 | SLA Deadline (+4h) → Slack | webhook, dateTime | ✅ |
| 8 | Webhook → Forward to Internal API | webhook, httpRequest, respondToWebhook | ✅ |
| 9 | Review Stripe Charges → Slack | manual, stripe | ✅ |
| 10 | Probe Fail Path → Slack | manual, fail, slackWebhook | ✅ |

Suites: `itops-metric-threshold-if`, `itops-filter-severity-list`, `itops-sla-deadline-datetime`, `itops-fail-path-slack`.

### 8.13 Batch 13 — Marketing ✅

Inspiriert von [n8n Marketing](https://n8n.io/workflows/categories/marketing/) (Email Campaigns, Social/Multi-Channel, Lead Scoring, AI Copy) — kuratiert, Kategorie `marketing`, kein Community-JSON-Import. IT-Ops-Batches pausiert bei 40 Templates.

| # | Template | Kern | Status |
|---|----------|------|--------|
| 1 | Signup → Welcome Email (SendGrid) | webhook, sendGrid | ✅ |
| 2 | Newsletter Blast → SMTP | webhook, sendEmail | ✅ |
| 3 | Campaign Launch → Slack + Discord | webhook, multi-notify | ✅ |
| 4 | Lead Score → Hot/Cold Route | webhook, code, if | ✅ |
| 5 | AI Ad Copy → OpenAI → Slack | webhook, openaiChat | ✅ |
| 6 | Content Brief → Notion | webhook, notion | ✅ |
| 7 | UTM Event → Google Sheets | webhook, googleSheets | ✅ |
| 8 | Daily Social Post Reminder → Slack | cron, slackWebhook | ✅ |
| 9 | Segment → Route Message | webhook, switch | ✅ |
| 10 | Promo Blast → Telegram | webhook, telegram | ✅ |

Suites: `mkt-campaign-slack-discord`, `mkt-lead-score-route`, `mkt-segment-switch`, `mkt-ai-copy-openai`.

### 8.14 Batch 14 — Marketing (weiter) ✅

Weiter inspiriert von [n8n Marketing](https://n8n.io/workflows/categories/marketing/) (Lead Capture, Content Calendar, SMS, Drip, Unsubscribe) — kuratiert, kein Community-JSON-Import.

| # | Template | Kern | Status |
|---|----------|------|--------|
| 1 | Form Lead → HubSpot + Slack | webhook, hubspot | ✅ |
| 2 | Campaign Asset → Airtable | webhook, airtable | ✅ |
| 3 | Content Idea → Trello Card | webhook, trello | ✅ |
| 4 | Flash Promo → Twilio SMS | webhook, twilio | ✅ |
| 5 | Blog Outline → Anthropic → Slack | webhook, anthropicChat | ✅ |
| 6 | Markdown Email → HTML → SendGrid | webhook, htmlMarkdown, sendGrid | ✅ |
| 7 | Unsubscribe → Slack + HTTP ACK | webhook, respondToWebhook | ✅ |
| 8 | Filter Engaged Leads from List | manual, splitOut, filter | ✅ |
| 9 | Drip Delay → Slack | webhook, wait | ✅ |
| 10 | Subscriber → Postgres Insert | webhook, postgres | ✅ |

Suites: `mkt-unsubscribe-ack`, `mkt-filter-engaged-leads`, `mkt-drip-wait-slack`, `mkt-anthropic-blog-outline`.

### 8.15 Batch 15 — Marketing (weiter) ✅

Weiter inspiriert von [n8n Marketing](https://n8n.io/workflows/categories/marketing/) (AI Subjects, List Hygiene, Multi-Channel, Tracking, Digests) — kuratiert, kein Community-JSON-Import.

| # | Template | Kern | Status |
|---|----------|------|--------|
| 1 | Gemini Subject Lines → Slack | webhook, geminiChat | ✅ |
| 2 | Event → MySQL Log | webhook, mysql | ✅ |
| 3 | Set Campaign Live Flag → Redis + Slack | webhook, redis | ✅ |
| 4 | Content Brief → GitHub Issue | webhook, github | ✅ |
| 5 | Creative Brief → Nextcloud | webhook, nextcloud | ✅ |
| 6 | Dedupe Email List | manual, splitOut, removeDuplicates | ✅ |
| 7 | Aggregate Campaign Events → Slack | manual, aggregate | ✅ |
| 8 | Channel → Route Send | webhook, switch | ✅ |
| 9 | Tracking Event → Forward API + ACK | webhook, httpRequest, respondToWebhook | ✅ |
| 10 | Weekly Digest Reminder → Slack | cron, slackWebhook | ✅ |

Suites: `mkt-channel-switch`, `mkt-dedupe-emails`, `mkt-aggregate-campaign-report`, `mkt-http-tracking-forward`.

### 8.16 Batch 16 — Marketing (weiter) ✅

Weiter inspiriert von [n8n Marketing](https://n8n.io/workflows/categories/marketing/) (Webinar, Coupons, A/B, Referrals, Lifecycle) — kuratiert, kein Community-JSON-Import.

| # | Template | Kern | Status |
|---|----------|------|--------|
| 1 | Webinar Reminder → SendGrid | webhook, sendGrid | ✅ |
| 2 | Coupon Eligibility → Route | webhook, if | ✅ |
| 3 | A/B Variant → Route | webhook, switch | ✅ |
| 4 | Merge Persona + Offer → Slack | manual, merge | ✅ |
| 5 | Launch Deadline (+3d) → Slack | webhook, dateTime | ✅ |
| 6 | Purchase → Thank-You Email | webhook, sendGrid | ✅ |
| 7 | Campaign Task → Jira | webhook, jira | ✅ |
| 8 | Error Workflow → Slack | errorTrigger, slackWebhook | ✅ |
| 9 | Referral Count → Tier Route | webhook, code, if | ✅ |
| 10 | Community Update → Discord | webhook, discordWebhook | ✅ |

Suites: `mkt-coupon-code-if`, `mkt-ab-test-switch`, `mkt-referral-code-score`, `mkt-discord-community-post`.

### 8.17 Batch 17 — Document Ops ✅

Erste 10 Templates, inspiriert von [n8n Document Ops](https://n8n.io/workflows/categories/document-ops/) — kuratiert (MD/HTML, Notion, Nextcloud, Sheets, AI-Summary, Binary, Approval, Trello, Chunking, Cron), kein Community-JSON-Import.

| # | Template | Kern | Status |
|---|----------|------|--------|
| 1 | Markdown → HTML → Slack | webhook, htmlMarkdown | ✅ |
| 2 | Webhook → Notion Page | webhook, notion | ✅ |
| 3 | Text Doc → Nextcloud | webhook, nextcloud | ✅ |
| 4 | Register Document → Sheets | webhook, googleSheets | ✅ |
| 5 | Summarize Doc → OpenAI → Slack | webhook, openaiChat | ✅ |
| 6 | Text ↔ Binary Roundtrip | manual, convertToBinary | ✅ |
| 7 | Approval Status → Route | webhook, switch | ✅ |
| 8 | Doc Review → Trello Card | webhook, trello | ✅ |
| 9 | Split Long Doc → Aggregate | manual, textSplitter | ✅ |
| 10 | Daily Doc Review Reminder → Slack | cron, slackWebhook | ✅ |

Suites: `docs-md-to-html-slack`, `docs-approval-switch`, `docs-ai-summarize-slack`, `docs-binary-roundtrip`, `docs-text-split-chunks`.

### 8.18 Batch 18 — Document Ops (weiter) ✅

Weiter inspiriert von [n8n Document Ops](https://n8n.io/workflows/categories/document-ops/) — kuratiert (Strip HTML, Email, Anthropic Meta, Airtable, GitHub, Jira, Filter, Dedupe, Intake ACK, Review-Deadline), kein Community-JSON-Import.

| # | Template | Kern | Status |
|---|----------|------|--------|
| 1 | Strip HTML → Plain Text → Slack | webhook, htmlMarkdown | ✅ |
| 2 | Markdown Doc → HTML → SendGrid | webhook, sendGrid | ✅ |
| 3 | Extract Meta → Anthropic → Slack | webhook, anthropicChat | ✅ |
| 4 | Catalog Document → Airtable | webhook, airtable | ✅ |
| 5 | Doc Change → GitHub Issue | webhook, github | ✅ |
| 6 | Doc Review Task → Jira | webhook, jira | ✅ |
| 7 | Filter Public Docs from List | manual, filter | ✅ |
| 8 | Dedupe Filename List | manual, removeDuplicates | ✅ |
| 9 | Intake → Slack + HTTP ACK | webhook, respondToWebhook | ✅ |
| 10 | Review Deadline (+2d) → Slack | webhook, dateTime | ✅ |

Suites: `docs-strip-html-slack`, `docs-filter-public`, `docs-dedupe-filenames`, `docs-intake-ack`, `docs-anthropic-extract`.

### 8.19 Batch 19 — Document Ops (weiter) ✅

Weiter inspiriert von [n8n Document Ops](https://n8n.io/workflows/categories/document-ops/) — kuratiert (Merge, Gemini Rewrite, Postgres Audit, Redis Lock, Confidential IF, Embargo Wait, Telegram, Error→Slack, HTTP Forward, Discord), kein Community-JSON-Import.

| # | Template | Kern | Status |
|---|----------|------|--------|
| 1 | Merge Meta + Body → Slack | manual, merge | ✅ |
| 2 | Plain-Language Rewrite → Gemini → Slack | webhook, geminiChat | ✅ |
| 3 | Doc Event → Postgres Audit Log | webhook, postgres | ✅ |
| 4 | Set Edit Lock → Redis + Slack | webhook, redis | ✅ |
| 5 | Confidential Flag → Route | webhook, if | ✅ |
| 6 | Embargo Delay → Slack | webhook, wait | ✅ |
| 7 | Published Doc → Telegram | webhook, telegram | ✅ |
| 8 | Error Workflow → Slack | errorTrigger, slackWebhook | ✅ |
| 9 | Doc Event → Forward API + ACK | webhook, httpRequest | ✅ |
| 10 | Published Doc → Discord | webhook, discordWebhook | ✅ |

Suites: `docs-merge-meta-body`, `docs-confidential-if`, `docs-embargo-wait`, `docs-http-forward-ack`, `docs-gemini-plain-language`.

### 8.20 Batch 20 — Document Ops (weiter) ✅

Weiter inspiriert von [n8n Document Ops](https://n8n.io/workflows/categories/document-ops/) — kuratiert (Wrap HTML, MySQL, Twilio, Wordcount, JSON Schema, HubSpot, Cron Digest, SMTP, Translate, Aggregate), kein Community-JSON-Import. **40 Document-Ops-Templates** insgesamt.

| # | Template | Kern | Status |
|---|----------|------|--------|
| 1 | Wrap Fragment → HTML Doc → Slack | webhook, htmlMarkdown | ✅ |
| 2 | Doc Event → MySQL Log | webhook, mysql | ✅ |
| 3 | Urgent Publish → Twilio SMS | webhook, twilio | ✅ |
| 4 | Word Count → Length Route | webhook, code, if | ✅ |
| 5 | Validate Meta → Schema → Slack | webhook, jsonSchema | ✅ |
| 6 | Doc Request → HubSpot + Slack | webhook, hubspot | ✅ |
| 7 | Weekly Stale Docs Digest → Slack | cron, slackWebhook | ✅ |
| 8 | Share Doc → SMTP | webhook, sendEmail | ✅ |
| 9 | Translate Doc → OpenAI → Slack | webhook, openaiChat | ✅ |
| 10 | Aggregate Titles → Slack Report | manual, aggregate | ✅ |

Suites: `docs-wrap-html-slack`, `docs-wordcount-route`, `docs-json-schema-meta`, `docs-openai-translate`, `docs-aggregate-titles`.

### 8.21 Batch 21 — Support ✅

Erste 10 Templates, inspiriert von [n8n Support](https://n8n.io/workflows/categories/support/) — kuratiert (Ticket Slack, Priority, AI Triage, Jira, Auto-Reply, Intake ACK, Trello, SLA, Sheets, VIP), kein Community-JSON-Import.

| # | Template | Kern | Status |
|---|----------|------|--------|
| 1 | New Ticket → Slack | webhook, slackWebhook | ✅ |
| 2 | Priority → Route | webhook, switch | ✅ |
| 3 | AI Triage → OpenAI → Slack | webhook, openaiChat | ✅ |
| 4 | Ticket → Jira Issue | webhook, jira | ✅ |
| 5 | Ticket → Auto-Reply SendGrid | webhook, sendGrid | ✅ |
| 6 | Intake → Slack + HTTP ACK | webhook, respondToWebhook | ✅ |
| 7 | Ticket → Trello Card | webhook, trello | ✅ |
| 8 | SLA Deadline (+4h) → Slack | webhook, dateTime | ✅ |
| 9 | Ticket → Sheets Log | webhook, googleSheets | ✅ |
| 10 | VIP Customer → Route | webhook, if | ✅ |

Suites: `support-ticket-slack`, `support-priority-switch`, `support-ai-triage`, `support-intake-ack`, `support-vip-if`.

### 8.22 Batch 22 — Support (weiter) ✅

Weiter inspiriert von [n8n Support](https://n8n.io/workflows/categories/support/) — kuratiert (Notion KB, Anthropic Draft, Telegram, HubSpot, Airtable, Filter Open, Dedupe, Error→Slack, Cron Backlog, Follow-up Wait), kein Community-JSON-Import.

| # | Template | Kern | Status |
|---|----------|------|--------|
| 1 | FAQ → Notion KB Page | webhook, notion | ✅ |
| 2 | Draft Reply → Anthropic → Slack | webhook, anthropicChat | ✅ |
| 3 | Escalation → Telegram | webhook, telegram | ✅ |
| 4 | Requester → HubSpot + Slack | webhook, hubspot | ✅ |
| 5 | Ticket → Airtable | webhook, airtable | ✅ |
| 6 | Filter Open Tickets from List | manual, filter | ✅ |
| 7 | Dedupe Requester Emails | manual, removeDuplicates | ✅ |
| 8 | Error Workflow → Slack | errorTrigger, slackWebhook | ✅ |
| 9 | Daily Backlog Reminder → Slack | cron, slackWebhook | ✅ |
| 10 | Follow-up Delay → Slack | webhook, wait | ✅ |

Suites: `support-anthropic-draft`, `support-filter-open`, `support-dedupe-emails`, `support-followup-wait`, `support-hubspot-contact`.

### 8.23 Batch 23 — Support (weiter) ✅

Weiter inspiriert von [n8n Support](https://n8n.io/workflows/categories/support/) — kuratiert (Gemini Category, Discord, GitHub, Postgres, Redis, MySQL, SMTP, Twilio, Merge, HTTP Forward), kein Community-JSON-Import.

| # | Template | Kern | Status |
|---|----------|------|--------|
| 1 | Categorize Ticket → Gemini → Slack | webhook, geminiChat | ✅ |
| 2 | Escalation → Discord | webhook, discordWebhook | ✅ |
| 3 | Bug Report → GitHub Issue | webhook, github | ✅ |
| 4 | Ticket Event → Postgres Audit | webhook, postgres | ✅ |
| 5 | Set Queue Paused Flag → Redis + Slack | webhook, redis | ✅ |
| 6 | Ticket Event → MySQL Log | webhook, mysql | ✅ |
| 7 | Manual Reply → SMTP | webhook, sendEmail | ✅ |
| 8 | Urgent Alert → Twilio SMS | webhook, twilio | ✅ |
| 9 | Merge Ticket + Customer → Slack | manual, merge | ✅ |
| 10 | Ticket Event → Forward API + ACK | webhook, httpRequest | ✅ |

Suites: `support-gemini-categorize`, `support-discord-escalate`, `support-merge-ticket-customer`, `support-http-forward-ack`.

### 8.24 Batch 24 — Support (weiter) ✅

Weiter inspiriert von [n8n Support](https://n8n.io/workflows/categories/support/) — kuratiert (CSAT, Schema, MD Reply, Nextcloud, Strip HTML, Aggregate, Weekly CSAT, Summarize, Channel Switch, Reopen), kein Community-JSON-Import. **40 Support-Templates** insgesamt.

| # | Template | Kern | Status |
|---|----------|------|--------|
| 1 | CSAT Score → Route | webhook, code, if | ✅ |
| 2 | Validate Ticket → Schema → Slack | webhook, jsonSchema | ✅ |
| 3 | Markdown Reply → HTML → SendGrid | webhook, sendGrid | ✅ |
| 4 | Ticket Note → Nextcloud | webhook, nextcloud | ✅ |
| 5 | Strip HTML Ticket Body → Slack | webhook, htmlMarkdown | ✅ |
| 6 | Aggregate Queue → Slack Report | manual, aggregate | ✅ |
| 7 | Weekly CSAT Reminder → Slack | cron, slackWebhook | ✅ |
| 8 | Summarize Thread → OpenAI → Slack | webhook, openaiChat | ✅ |
| 9 | Channel → Route | webhook, switch | ✅ |
| 10 | Reopen Flag → Route | webhook, if | ✅ |

Suites: `support-csat-score-route`, `support-json-schema-ticket`, `support-strip-html-slack`, `support-channel-switch`, `support-reopen-if`.

### 8.25 Batch 25 — Other ✅

Erste 10 Templates, inspiriert von [n8n Other](https://n8n.io/workflows/categories/other/) — kuratiert (Ping, Heartbeat, Weather, HTTP GET, Stripe Notify, OpenAI Ask, Sheets, Discord, Status Switch, Intake ACK), kein Community-JSON-Import.

| # | Template | Kern | Status |
|---|----------|------|--------|
| 1 | Webhook Ping → Slack | webhook, slackWebhook | ✅ |
| 2 | Daily Heartbeat → Slack | cron, slackWebhook | ✅ |
| 3 | City Weather → OpenWeather → Slack | webhook, openWeatherMap | ✅ |
| 4 | HTTP GET → Log Status | webhook, httpRequest | ✅ |
| 5 | Stripe Event → Slack | webhook, slackWebhook | ✅ |
| 6 | Ask → OpenAI → Slack | webhook, openaiChat | ✅ |
| 7 | Event → Sheets Append | webhook, googleSheets | ✅ |
| 8 | Webhook Ping → Discord | webhook, discordWebhook | ✅ |
| 9 | Status → Route | webhook, switch | ✅ |
| 10 | Intake → Slack + HTTP ACK | webhook, respondToWebhook | ✅ |

Suites: `other-webhook-slack`, `other-status-switch`, `other-intake-ack`, `other-http-get-log`, `other-weather-slack`.

**Akzeptanzkriterien pro Template-Batch**
- Templates erscheinen in der UI / per API
- Ein Klick erzeugt einen Workflow im aktuellen Projekt
- Fehlende Credentials sind klar im Template-README / UI-Hinweis dokumentiert
- Smoke: mindestens 3 Templates des Batches manuell ausführbar

**Bewusst nicht:** Marketplace, Community-Upload, 1:1-Import aller n8n.com-Templates, lizenzierte Premium-Templates.

---

## Phase 9 — Workflow Test Harness (USP) ✅ 9.1–9.4

**Nordstern:** Visuell wie n8n — aber Workflows sind testbar und dürfen ohne Angst gegen Mocks laufen.

n8n hat einen Test-Runner intern gebaut und wieder entfernt (nur AI-Evaluations bleiben). Wir bauen bewusst schmal: **Dateien + HTTP-Intercept + CI** — kein zweiter Editor, keine Dataset-UI.

**Prinzipien**
- Intercept *unter* dem Node: Node läuft (URL, Auth, Parameter, Pagination); nur der ausgehende Call ist gefaked. Pin-Output / Node überspringen ist kein Test.
- Testfälle kommen aus Dateien, nicht nur aus vergangenen Executions — sonst sind „API gibt 500“ und „leere Liste“ nicht autorisierbar.
- Keine neuen DB-Tabellen in 9.1–9.2. UI und Record-from-Execution erst danach.
- Credentials in Tests: Dummy/Fixtures, nie Produktions-Secrets. `getCredentials` injiziert Testdaten.

### Dateiformat

```text
tests/workflows/<slug>/
  suite.yaml          — Fälle, Intercepts, Assertions
  cases/
    happy-path.json   — Trigger-Items (`INodeExecutionData[]`)
    slack-500.json
```

`suite.yaml` (implementiert in `@n8n-rebuild/workflow-test`):

```yaml
workflow: templates/webhook-to-slack.json
cases:
  - id: happy-path
    trigger:
      nodeId: webhook
      itemsFile: cases/happy-path.json
    intercepts:
      - match: { method: POST, urlContains: hooks.slack.com }
        response: { status: 200, json: { ok: true } }
    expect:
      status: success                       # | error
      node: slackWebhook
      outputContains: { json: { slackOk: true } }
      outbound:
        - match: { urlContains: hooks.slack.com }
          bodyContains: { text: "Webhook ping:" }
  - id: slack-500
    trigger:
      nodeId: webhook
      itemsFile: cases/slack-500.json
    intercepts:
      - match: { method: POST, urlContains: hooks.slack.com }
        response: { status: 500, json: { ok: false } }
    expect:
      status: error
```

CLI: `pnpm test:workflow webhook-to-slack` → Exit 0/1 + JUnit unter `tests/results/`.

### 9.1 Engine: HTTP-Intercept ✅

| Task | Beschreibung |
|------|----------------|
| `IWorkflowExecuteOptions.httpIntercept?` | Hook vor jedem ausgehenden HTTP (HTTP Request + Nodes, die `fetch`/Clients nutzen) |
| Record outbound | Methode, URL, Headers (redacted), Body — für Assertions |
| Replay inbound | Status, JSON/Text, optional Latency |
| Kein Netz | Unmatched Call in Test-Mode → Fail (kein stiller Prod-Hit) |

Einstiegspunkt: `packages/shared/src/http/client.ts` (`httpFetch` + ALS) + `executeWorkflow` wrappt `runWithHttpRuntime`. Nodes nutzen `httpFetch`.

### 9.2 CLI + Assertions ✅

| Task | Beschreibung |
|------|----------------|
| Suite laden | YAML + `cases/*.json` |
| Runner | Workflow einmal pro Fall, mit Intercepts |
| Assertions | Execution-Status, Node-Output, Outbound-Calls |
| CI | JUnit-XML, `pnpm test:workflow` / `pnpm test:workflows` (alle Suites) |
| Demo | `tests/workflows/webhook-to-slack/` (+ http-bin, cron-discord, multi-notify) |

### 9.3 Record from Execution (optional) ✅

Eine echte Execution → Skeleton-`suite.yaml` + `cases/…json` (Trigger-Items + outbound als Intercept-Vorlage). Hand-edit bleibt die Quelle der Wahrheit.

CLI: `pnpm test:workflow:record -- --slug <slug> --workflow <path> --execution <file.json> [--embed-workflow]`  
API/Editor: `POST /workflow-tests/record` bzw. Executions → **Save as test case**.

### 9.4 Editor (optional, nach CLI) ✅

„Als Testfall speichern“ an einer Execution; Suite-Liste + letztes CLI-Ergebnis + Run-Button. Kein Test-Authoring-IDE — Dateien bleiben canonical.

Tab **Tests** listet `tests/workflows/*` und zeigt JUnit unter `tests/results/`.

**Akzeptanzkriterien Phase 9 (9.1 + 9.2 Pflicht)**
- `pnpm test:workflow webhook-to-slack` läuft ohne Slack-Netzwerk und ist grün bei 200-Fixture
- Derselbe Workflow mit 500-Fixture wird rot bzw. trifft den Error-Pfad, je nach Suite-`expect`
- Ein ungemockter HTTP-Call im Test-Mode bricht ab (kein stilles Live-Senden)
- JUnit-Datei existiert nach dem Lauf (CI-tauglich)

**Bewusst nicht in Phase 9:** Canvas-Diff / Git-Review-UI, Dry-Run-Schalter für alle SaaS-SDKs, PII-Redaction der Execution-DB, Multiplayer-Editor, Dataset-Evaluations à la n8n.

**Danach (nicht jetzt):** Visueller Workflow-Diff (Phase 5), Execution-TTL / PII-Scanner, CI-Workflow.

---

## Vergleich: n8n Enterprise vs. dieses Projekt

| n8n Enterprise Feature | Roadmap |
|----------------------|---------|
| SSO (OIDC/SAML/LDAP) | OIDC ✅ · SAML/LDAP ➖ |
| 2FA | ➖ |
| RBAC / Custom Roles | Basis ✅ · Project-Roles ✅ Phase 6.1 |
| Credentials (encrypted) | ✅ Phase 4 |
| External Secrets (Vault, AWS, Azure) | Vault ✅ · AWS/Azure ➖ |
| Git Sync / Environments | Phase 5 (übersprungen vorerst) |
| S3/Azure Binary Storage | MinIO/S3 ✅ · Azure ➖ |
| Audit Log | ✅ Phase 6.2 |
| Log Streaming / OpenTelemetry | Streaming ✅ · OTel ✅ |
| Projects & Folders | ✅ Phase 6.1 |
| 400+ Integrations / AI Agents | Phase 7 kuratiert ✅ · Marketplace/Agents ➖ |
| Template Library | Phase 8 kuratiert ✅ · n8n.com Marketplace ➖ |
| Dry-Run (HTTP) | ✅ Drawer-Toggle |
| Workflow Unit Tests / HTTP-Mocks | Phase 9 ✅ 9.1–9.4 (n8n: nicht GA) |
| HA / Multi-main / OEM | ➖ |
| Community Node Registry | ➖ |

---

## Bewusst out of scope ➖

Diese Features sind für ein Solo-Lernprojekt nicht geplant:

- Vollständiger Node-Marketplace (2000+ Integrationen)
- Vollständige n8n.com Template-Library (11k+) / Community-Upload
- Vollständige AI/LangChain Agents, MCP-Katalog, Partner Nodes
- SAML, LDAP, 2FA, IdP-Gruppen-Sync
- High Availability, Multi-main, Worker-Autoscaling
- White-Label / OEM
- 1:1-Kopie des proprietären n8n Enterprise-Codes (`.ee.`-Module)
- n8n-Evaluations (Dataset-UI, AI-Metriken) — Phase 9 ist File-Harness, kein Evaluations-Klon

---

## Empfohlene Reihenfolge

```text
1. ~~Phase 3–4~~ ✅
2. Phase 5 überspringen (Git Sync / Environments)
3. ~~Phase 6 Governance & Ops~~ ✅
4. ~~Editor UI n8n-ähnlich (Redesign)~~ ✅
5. ~~Phase 7.1–7.4~~ ✅
6. ~~Phase 8.0–8.25 Templates~~ ✅
7. ~~Phase 9 Workflow Test Harness (9.1–9.4)~~ ✅
8. ~~Dry-Run UI + OpenTelemetry~~ ✅
9. Optional später: Phase 5 (Canvas-Diff / Git Sync), CI-Workflow, Typen/`$json`-Schema
```

---

## Dev-Quickstart

```bash
docker compose up -d
pnpm db:push
pnpm dev
```

Mit Auth:

```bash
docker compose --profile auth up -d
# .env: AUTH_ENABLED=true
pnpm dev
```

Mit Vault + MinIO:

```bash
docker compose --profile secrets --profile storage up -d
# .env: EXTERNAL_SECRETS_PROVIDER=vault, BINARY_STORAGE_MODE=s3
pnpm dev
```

Mit OpenTelemetry + Jaeger:

```bash
docker compose --profile otel up -d
# .env: OTEL_ENABLED=true
pnpm dev
# UI: http://localhost:16686
```

Workflow-Tests:

```bash
pnpm test:workflows
```

---

## Paket-Struktur

```text
packages/shared/         — Types, Schemas, Expressions, Binary Helpers, httpFetch
packages/nodes/          — Node-Plugins + Registry
packages/engine/         — Runner, Graph, Error Handling
packages/api/            — Fastify, Drizzle, Auth, Services
packages/editor/         — Vue 3 App, Stores, Components
packages/workflow-test/  — Suite CLI, Record, Assertions, JUnit
```

---

*Letzte Aktualisierung: August 2026*
