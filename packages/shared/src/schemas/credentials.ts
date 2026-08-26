import { z } from 'zod';

const httpHeaderAuthDataSchema = z.object({
  name: z.string().min(1).max(255),
  value: z.string().min(1),
});

const httpBasicAuthDataSchema = z.object({
  user: z.string().min(1).max(255),
  password: z.string().min(1),
});

const apiKeyDataSchema = z.object({
  key: z.string().min(1).max(255),
  value: z.string().min(1),
  location: z.enum(['header', 'query']),
});

const smtpDataSchema = z.object({
  host: z.string().min(1).max(255),
  port: z.coerce.number().int().min(1).max(65535),
  user: z.string().min(1).max(255),
  password: z.string().min(1),
  secure: z.boolean().default(false),
});

const tokenDataSchema = z.object({
  accessToken: z.string().min(1),
});

const openWeatherDataSchema = z.object({
  apiKey: z.string().min(1),
});

const connectionStringSchema = z.object({
  connectionString: z.string().min(1),
});

const redisDataSchema = z.object({
  url: z.string().min(1),
});

const trelloDataSchema = z.object({
  apiKey: z.string().min(1),
  token: z.string().min(1),
});

const twilioDataSchema = z.object({
  accountSid: z.string().min(1),
  authToken: z.string().min(1),
});

const nextcloudDataSchema = z.object({
  baseUrl: z.string().min(1),
  user: z.string().min(1),
  password: z.string().min(1),
});

const namedCredential = <T extends string, D extends z.ZodTypeAny>(type: T, data: D) =>
  z.object({
    name: z.string().min(1).max(255),
    type: z.literal(type),
    data,
  });

export const createCredentialSchema = z.discriminatedUnion('type', [
  namedCredential('httpHeaderAuth', httpHeaderAuthDataSchema),
  namedCredential('httpBasicAuth', httpBasicAuthDataSchema),
  namedCredential('apiKey', apiKeyDataSchema),
  namedCredential('smtp', smtpDataSchema),
  namedCredential('telegramApi', tokenDataSchema),
  namedCredential('githubApi', tokenDataSchema),
  namedCredential('slackApi', tokenDataSchema),
  namedCredential('openWeatherApi', openWeatherDataSchema),
  namedCredential('postgres', connectionStringSchema),
  namedCredential('mysql', connectionStringSchema),
  namedCredential('redis', redisDataSchema),
  namedCredential('googleApi', tokenDataSchema),
  namedCredential('notionApi', tokenDataSchema),
  namedCredential('airtableApi', tokenDataSchema),
  namedCredential('trelloApi', trelloDataSchema),
  namedCredential('hubspotApi', tokenDataSchema),
  namedCredential('stripeApi', tokenDataSchema),
  namedCredential('twilioApi', twilioDataSchema),
  namedCredential('sendGridApi', tokenDataSchema),
  namedCredential('jiraApi', tokenDataSchema),
  namedCredential('nextcloudApi', nextcloudDataSchema),
  namedCredential('openaiApi', tokenDataSchema),
  namedCredential('anthropicApi', tokenDataSchema),
  namedCredential('geminiApi', tokenDataSchema),
]);

export const updateCredentialSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  data: z
    .union([
      httpHeaderAuthDataSchema,
      httpBasicAuthDataSchema,
      apiKeyDataSchema,
      smtpDataSchema,
      tokenDataSchema,
      openWeatherDataSchema,
      connectionStringSchema,
      redisDataSchema,
      trelloDataSchema,
      twilioDataSchema,
      nextcloudDataSchema,
    ])
    .optional(),
});

export type CreateCredentialInput = z.infer<typeof createCredentialSchema>;
export type UpdateCredentialInput = z.infer<typeof updateCredentialSchema>;
