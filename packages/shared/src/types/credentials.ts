export type CredentialType =
  | 'httpHeaderAuth'
  | 'httpBasicAuth'
  | 'apiKey'
  | 'smtp'
  | 'telegramApi'
  | 'githubApi'
  | 'slackApi'
  | 'openWeatherApi'
  | 'postgres'
  | 'mysql'
  | 'redis'
  | 'googleApi'
  | 'notionApi'
  | 'airtableApi'
  | 'trelloApi'
  | 'hubspotApi'
  | 'stripeApi'
  | 'twilioApi'
  | 'sendGridApi'
  | 'jiraApi'
  | 'nextcloudApi'
  | 'openaiApi'
  | 'anthropicApi'
  | 'geminiApi';

export interface ICredential {
  id: string;
  name: string;
  type: CredentialType;
  ownerId: string | null;
  vaultPath: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IHttpHeaderAuthData {
  name: string;
  value: string;
}

export interface IHttpBasicAuthData {
  user: string;
  password: string;
}

export interface IApiKeyAuthData {
  key: string;
  value: string;
  location: 'header' | 'query';
}

export interface ISmtpAuthData {
  host: string;
  port: number;
  user: string;
  password: string;
  secure: boolean;
}

export interface ITelegramApiData {
  accessToken: string;
}

export interface IGithubApiData {
  accessToken: string;
}

export interface ISlackApiData {
  accessToken: string;
}

export interface IOpenWeatherApiData {
  apiKey: string;
}

export interface IPostgresCredentialData {
  connectionString: string;
}

export interface IMysqlCredentialData {
  connectionString: string;
}

export interface IRedisCredentialData {
  url: string;
}

export interface ITokenCredentialData {
  accessToken: string;
}

export interface ITrelloApiData {
  apiKey: string;
  token: string;
}

export interface ITwilioApiData {
  accountSid: string;
  authToken: string;
}

export interface INextcloudApiData {
  baseUrl: string;
  user: string;
  password: string;
}

export type ICredentialData =
  | ({ type: 'httpHeaderAuth' } & IHttpHeaderAuthData)
  | ({ type: 'httpBasicAuth' } & IHttpBasicAuthData)
  | ({ type: 'apiKey' } & IApiKeyAuthData)
  | ({ type: 'smtp' } & ISmtpAuthData)
  | ({ type: 'telegramApi' } & ITelegramApiData)
  | ({ type: 'githubApi' } & IGithubApiData)
  | ({ type: 'slackApi' } & ISlackApiData)
  | ({ type: 'openWeatherApi' } & IOpenWeatherApiData)
  | ({ type: 'postgres' } & IPostgresCredentialData)
  | ({ type: 'mysql' } & IMysqlCredentialData)
  | ({ type: 'redis' } & IRedisCredentialData)
  | ({ type: 'googleApi' } & ITokenCredentialData)
  | ({ type: 'notionApi' } & ITokenCredentialData)
  | ({ type: 'airtableApi' } & ITokenCredentialData)
  | ({ type: 'trelloApi' } & ITrelloApiData)
  | ({ type: 'hubspotApi' } & ITokenCredentialData)
  | ({ type: 'stripeApi' } & ITokenCredentialData)
  | ({ type: 'twilioApi' } & ITwilioApiData)
  | ({ type: 'sendGridApi' } & ITokenCredentialData)
  | ({ type: 'jiraApi' } & ITokenCredentialData)
  | ({ type: 'nextcloudApi' } & INextcloudApiData)
  | ({ type: 'openaiApi' } & ITokenCredentialData)
  | ({ type: 'anthropicApi' } & ITokenCredentialData)
  | ({ type: 'geminiApi' } & ITokenCredentialData);

export const CREDENTIAL_TYPE_LABELS: Record<CredentialType, string> = {
  httpHeaderAuth: 'HTTP Header Auth',
  httpBasicAuth: 'HTTP Basic Auth',
  apiKey: 'API Key',
  smtp: 'SMTP',
  telegramApi: 'Telegram Bot',
  githubApi: 'GitHub Token',
  slackApi: 'Slack Bot Token',
  openWeatherApi: 'OpenWeatherMap',
  postgres: 'Postgres',
  mysql: 'MySQL',
  redis: 'Redis',
  googleApi: 'Google API Token',
  notionApi: 'Notion Integration',
  airtableApi: 'Airtable PAT',
  trelloApi: 'Trello API',
  hubspotApi: 'HubSpot Private App',
  stripeApi: 'Stripe Secret Key',
  twilioApi: 'Twilio',
  sendGridApi: 'SendGrid API Key',
  jiraApi: 'Jira API Token',
  nextcloudApi: 'Nextcloud',
  openaiApi: 'OpenAI API Key',
  anthropicApi: 'Anthropic API Key',
  geminiApi: 'Google Gemini API Key',
};
