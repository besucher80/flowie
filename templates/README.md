# Workflow Templates

Kuratierte Demo-Workflows für n8n-rebuild (Phase 8).  
Inspiriert von [n8n.io/workflows](https://n8n.io/workflows/) — **nicht** der vollständige Marketplace.

## Format

Jede Datei `*.json`:

```json
{
  "id": "slug",
  "name": "Display name",
  "description": "…",
  "category": "getting-started",
  "credentials": ["smtp"],
  "workflow": {
    "name": "…",
    "nodes": [],
    "connections": [],
    "settings": {}
  }
}
```

- `credentials`: Hinweis-Liste von Credential-Typen (keine Secrets im JSON)
- Node-IDs müssen gültige UUIDs sein (API-Schema)

## Batch 8.1 — Getting Started

| ID | Name | Credentials |
|----|------|-------------|
| `hello-world` | Hello World | — |
| `webhook-echo` | Webhook Echo + Respond | — (POST `/api/webhook/echo-demo`) |
| `cron-heartbeat` | Cron Heartbeat | — |
| `http-bin-request` | HTTP Bin Request | — (braucht Internet) |
| `if-branch-demo` | If Branch Demo | — |
| `switch-router` | Switch Router | — |
| `merge-two-branches` | Merge Two Branches | — |
| `filter-aggregate` | Filter + Aggregate | — |
| `code-transform` | Code Transform | — |
| `error-path-demo` | Error Path Demo | — |

## Batch 8.2 — Notify & Integrate

| ID | Name | Credentials / Setup |
|----|------|---------------------|
| `webhook-to-slack` | Webhook → Slack Webhook | Slack Incoming Webhook URL (POST `/api/webhook/notify-slack`) |
| `cron-discord-ping` | Cron → Discord Status Ping | Discord webhook URL |
| `manual-telegram` | Manual → Telegram Message | `telegramApi` + chatId |
| `webhook-send-email` | Webhook → Send Email (SMTP) | `smtp` (POST `/api/webhook/notify-email`) |
| `cron-weather-slack` | Cron → OpenWeatherMap → Slack | `openWeatherApi` + Slack webhook |
| `manual-github-issue` | Manual → GitHub Create Issue | `githubApi` + owner/repo |
| `webhook-postgres-insert` | Webhook → Postgres Insert | `postgres` (POST `/api/webhook/notify-postgres`) |
| `cron-redis-counter` | Cron → Redis Counter ++ | `redis` |
| `webhook-mysql-respond` | Webhook → MySQL → Respond | `mysql` (POST `/api/webhook/notify-mysql`) |
| `multi-notify` | Multi-Notify (Slack + Discord) | Slack + Discord webhook URLs (POST `/api/webhook/multi-notify`) |

## Batch 8.3 — Ops & Data

| ID | Name | Credentials / Setup |
|----|------|---------------------|
| `webhook-google-sheets` | Webhook → Google Sheets | `googleApi` + spreadsheetId (POST `/api/webhook/ops-sheets`) |
| `webhook-notion-page` | Webhook → Notion Page | `notionApi` + parent page ID (POST `/api/webhook/ops-notion`) |
| `webhook-airtable` | Webhook → Airtable | `airtableApi` + base/table (POST `/api/webhook/ops-airtable`) |
| `webhook-trello-card` | Webhook → Trello Card | `trelloApi` + listId (POST `/api/webhook/ops-trello`) |
| `webhook-hubspot-contact` | Webhook → HubSpot Contact | `hubspotApi` (POST `/api/webhook/ops-hubspot`) |
| `stripe-webhook-slack` | Stripe Webhook → Slack | Slack Incoming Webhook (POST `/api/webhook/ops-stripe`) |
| `webhook-twilio-sms` | Webhook → Twilio SMS | `twilioApi` + From/To (POST `/api/webhook/ops-twilio`) |
| `webhook-sendgrid` | Webhook → SendGrid | `sendGridApi` (POST `/api/webhook/ops-sendgrid`) |
| `webhook-jira-issue` | Webhook → Jira Issue | `jiraApi` as `email:apiToken` (POST `/api/webhook/ops-jira`) |
| `manual-nextcloud-upload` | Manual → Nextcloud Upload | `nextcloudApi` |

## Batch 8.4 — AI Light

| ID | Name | Credentials / Setup |
|----|------|---------------------|
| `webhook-openai-chat` | Webhook → OpenAI → Respond | `openaiApi` (POST `/api/webhook/ai-chat`) |
| `manual-anthropic-summarize` | Manual → Anthropic Summarize | `anthropicApi` |
| `manual-gemini-qa` | Manual → Gemini Q&A | `geminiApi` |
| `manual-rag-light` | Manual → RAG Light | `openaiApi` (in-memory vectors) |
| `manual-http-tool-llm` | Manual → HTTP Tool + LLM | `openaiApi` + Internet |

## Nutzung

1. API: `GET /api/templates`
2. Anlegen: `POST /api/workflows/from-template/:id` mit optional `{ "projectId": "…" }`
3. Editor: Toolbar → **Templates**
4. Credential-IDs und Webhook-URLs in den Nodes nach dem Import setzen
