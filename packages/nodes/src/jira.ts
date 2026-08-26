import type { INodeType } from '@n8n-rebuild/shared';
import { httpFetch, mergeItemJson } from '@n8n-rebuild/shared';

export const jiraNode: INodeType = {
  description: {
    displayName: 'Jira',
    name: 'jira',
    group: ['output'],
    description: 'Create a Jira Cloud issue (Basic auth: email + API token in credential)',
    version: 1,
    defaults: { name: 'Jira' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['jiraApi'],
        default: '',
        required: true,
        description: 'Store accessToken as "email:apiToken"',
      },
      {
        displayName: 'Site URL',
        name: 'siteUrl',
        type: 'string',
        default: 'https://your-domain.atlassian.net',
        required: true,
      },
      {
        displayName: 'Project Key',
        name: 'projectKey',
        type: 'string',
        default: 'PROJ',
        required: true,
      },
      {
        displayName: 'Summary',
        name: 'summary',
        type: 'string',
        default: '{{ $json.message }}',
        required: true,
      },
      {
        displayName: 'Issue Type',
        name: 'issueType',
        type: 'string',
        default: 'Task',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const credentialId = String(context.getNodeParameter('credentialId', 0) ?? '').trim();
    if (!credentialId) throw new Error('Jira credential is required');
    if (!context.getCredentials) throw new Error('Credential resolver unavailable');

    const credential = await context.getCredentials(credentialId);
    if (credential.type !== 'jiraApi') throw new Error('Expected jiraApi credential');

    const tokenParts = credential.accessToken.split(':');
    if (tokenParts.length < 2) {
      throw new Error('Jira credential accessToken must be "email:apiToken"');
    }
    const email = tokenParts[0]!;
    const apiToken = tokenParts.slice(1).join(':');
    const basic = Buffer.from(`${email}:${apiToken}`).toString('base64');

    const output = [];
    for (let index = 0; index < items.length; index++) {
      const siteUrl = String(context.getNodeParameter('siteUrl', index) ?? '')
        .trim()
        .replace(/\/$/, '');
      const projectKey = String(context.getNodeParameter('projectKey', index) ?? '').trim();
      const summary = String(context.getNodeParameter('summary', index) ?? '').trim();
      const issueType = String(context.getNodeParameter('issueType', index) ?? 'Task').trim();
      if (!siteUrl || !projectKey || !summary) {
        throw new Error('Site URL, Project Key and Summary are required');
      }

      const response = await httpFetch(`${siteUrl}/rest/api/3/issue`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basic}`,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fields: {
            project: { key: projectKey },
            summary,
            issuetype: { name: issueType },
          },
        }),
      });
      const body = (await response.json()) as Record<string, unknown>;
      if (!response.ok) {
        throw new Error(`Jira create issue failed (${response.status}): ${JSON.stringify(body)}`);
      }

      output.push(mergeItemJson(items[index], { jiraOk: true, jiraIssue: body }));
    }

    return [output];
  },
};
