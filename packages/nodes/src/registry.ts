import { googleSheetsNode } from './google-sheets.js';
import { htmlMarkdownNode } from './html-markdown.js';
import { httpRequest } from './http-request.js';
import { hubspotNode } from './hubspot.js';
import { ifNode } from './if.js';
import { jiraNode } from './jira.js';
import { jsonSchemaNode } from './json-schema.js';
import { logOutput } from './log-output.js';
import { manualTrigger } from './manual-trigger.js';
import { mergeNode } from './merge.js';
import { mysqlNode } from './mysql.js';
import { nextcloudNode } from './nextcloud.js';
import { noOpNode } from './no-op.js';
import { notionNode } from './notion.js';
import { openaiChatNode } from './openai-chat.js';
import { openWeatherMapNode } from './openweathermap.js';
import { postgresNode } from './postgres.js';
import { redisNode } from './redis.js';
import { removeDuplicatesNode } from './remove-duplicates.js';
import { respondToWebhook } from './respond-to-webhook.js';
import { sendEmailNode } from './send-email.js';
import { sendGridNode } from './sendgrid.js';
import { setNode } from './set.js';
import { simpleMemoryNode } from './simple-memory.js';
import { slackNode } from './slack.js';
import { slackWebhook } from './slack-webhook.js';
import { splitOutNode } from './split-out.js';
import { stripeNode } from './stripe.js';
import { switchNode } from './switch.js';
import { telegramNode } from './telegram.js';
import { textSplitterNode } from './text-splitter.js';
import { trelloNode } from './trello.js';
import { twilioNode } from './twilio.js';
import { vectorStoreNode } from './vector-store.js';
import { waitNode } from './wait.js';
import { webhookTrigger } from './webhook-trigger.js';
import { anthropicChatNode } from './anthropic-chat.js';
import { embeddingsNode } from './embeddings.js';
import { geminiChatNode } from './gemini-chat.js';
import { airtableNode } from './airtable.js';
import { aggregateNode } from './aggregate.js';
import { convertToBinary } from './convert-to-binary.js';
import { codeNode } from './code.js';
import { cronTrigger } from './cron-trigger.js';
import { dateTimeNode } from './date-time.js';
import { discordWebhook } from './discord-webhook.js';
import { errorTrigger } from './error-trigger.js';
import { executeWorkflowNode } from './execute-workflow.js';
import { extractFromBinary } from './extract-from-binary.js';
import { failNode } from './fail.js';
import { filterNode } from './filter.js';
import { githubNode } from './github.js';
import type { INodeType } from '@n8n-rebuild/shared';

const nodeRegistry = new Map<string, INodeType>([
  [manualTrigger.description.name, manualTrigger],
  [webhookTrigger.description.name, webhookTrigger],
  [cronTrigger.description.name, cronTrigger],
  [setNode.description.name, setNode],
  [codeNode.description.name, codeNode],
  [ifNode.description.name, ifNode],
  [switchNode.description.name, switchNode],
  [filterNode.description.name, filterNode],
  [mergeNode.description.name, mergeNode],
  [splitOutNode.description.name, splitOutNode],
  [aggregateNode.description.name, aggregateNode],
  [removeDuplicatesNode.description.name, removeDuplicatesNode],
  [noOpNode.description.name, noOpNode],
  [dateTimeNode.description.name, dateTimeNode],
  [htmlMarkdownNode.description.name, htmlMarkdownNode],
  [httpRequest.description.name, httpRequest],
  [postgresNode.description.name, postgresNode],
  [mysqlNode.description.name, mysqlNode],
  [redisNode.description.name, redisNode],
  [convertToBinary.description.name, convertToBinary],
  [extractFromBinary.description.name, extractFromBinary],
  [executeWorkflowNode.description.name, executeWorkflowNode],
  [waitNode.description.name, waitNode],
  [respondToWebhook.description.name, respondToWebhook],
  [discordWebhook.description.name, discordWebhook],
  [telegramNode.description.name, telegramNode],
  [sendEmailNode.description.name, sendEmailNode],
  [githubNode.description.name, githubNode],
  [openWeatherMapNode.description.name, openWeatherMapNode],
  [slackNode.description.name, slackNode],
  [slackWebhook.description.name, slackWebhook],
  [googleSheetsNode.description.name, googleSheetsNode],
  [notionNode.description.name, notionNode],
  [airtableNode.description.name, airtableNode],
  [trelloNode.description.name, trelloNode],
  [hubspotNode.description.name, hubspotNode],
  [stripeNode.description.name, stripeNode],
  [twilioNode.description.name, twilioNode],
  [sendGridNode.description.name, sendGridNode],
  [jiraNode.description.name, jiraNode],
  [nextcloudNode.description.name, nextcloudNode],
  [openaiChatNode.description.name, openaiChatNode],
  [anthropicChatNode.description.name, anthropicChatNode],
  [geminiChatNode.description.name, geminiChatNode],
  [jsonSchemaNode.description.name, jsonSchemaNode],
  [simpleMemoryNode.description.name, simpleMemoryNode],
  [textSplitterNode.description.name, textSplitterNode],
  [embeddingsNode.description.name, embeddingsNode],
  [vectorStoreNode.description.name, vectorStoreNode],
  [logOutput.description.name, logOutput],
  [failNode.description.name, failNode],
  [errorTrigger.description.name, errorTrigger],
]);

export function getNodeType(name: string): INodeType | undefined {
  return nodeRegistry.get(name);
}

export function getAllNodeTypes(): INodeType[] {
  return Array.from(nodeRegistry.values());
}
