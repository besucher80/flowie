import type { INodeType } from '@n8n-rebuild/shared';
import { httpFetch, mergeItemJson } from '@n8n-rebuild/shared';

export const githubNode: INodeType = {
  description: {
    displayName: 'GitHub',
    name: 'github',
    group: ['output'],
    description: 'Create a GitHub issue or issue comment',
    version: 1,
    defaults: { name: 'GitHub' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['githubApi'],
        default: '',
        required: true,
      },
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'string',
        default: 'createIssue',
        description: 'createIssue | createComment',
      },
      {
        displayName: 'Owner',
        name: 'owner',
        type: 'string',
        default: '',
        required: true,
      },
      {
        displayName: 'Repository',
        name: 'repo',
        type: 'string',
        default: '',
        required: true,
      },
      {
        displayName: 'Title',
        name: 'title',
        type: 'string',
        default: 'Issue from n8n-rebuild',
        description: 'Used for createIssue',
      },
      {
        displayName: 'Body',
        name: 'body',
        type: 'string',
        default: '{{ $json.message }}',
      },
      {
        displayName: 'Issue Number',
        name: 'issueNumber',
        type: 'number',
        default: 1,
        description: 'Used for createComment',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const credentialId = String(context.getNodeParameter('credentialId', 0) ?? '').trim();
    if (!credentialId) throw new Error('GitHub credential is required');
    if (!context.getCredentials) throw new Error('Credential resolver unavailable');

    const credential = await context.getCredentials(credentialId);
    if (credential.type !== 'githubApi') {
      throw new Error('Expected githubApi credential');
    }

    const output = [];
    for (let index = 0; index < items.length; index++) {
      const operation = String(context.getNodeParameter('operation', index) ?? 'createIssue');
      const owner = String(context.getNodeParameter('owner', index) ?? '').trim();
      const repo = String(context.getNodeParameter('repo', index) ?? '').trim();
      const body = String(context.getNodeParameter('body', index) ?? '');

      let url: string;
      let payload: Record<string, unknown>;

      if (operation === 'createComment') {
        const issueNumber = Number(context.getNodeParameter('issueNumber', index) ?? 0);
        url = `https://api.github.com/repos/${owner}/${repo}/issues/${issueNumber}/comments`;
        payload = { body };
      } else {
        const title = String(context.getNodeParameter('title', index) ?? 'Issue');
        url = `https://api.github.com/repos/${owner}/${repo}/issues`;
        payload = { title, body };
      }

      const response = await httpFetch(url, {
        method: 'POST',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${credential.accessToken}`,
          'X-GitHub-Api-Version': '2022-11-28',
          'Content-Type': 'application/json',
          'User-Agent': 'n8n-rebuild',
        },
        body: JSON.stringify(payload),
      });

      const result = (await response.json()) as Record<string, unknown>;
      if (!response.ok) {
        throw new Error(`GitHub API failed (${response.status}): ${JSON.stringify(result)}`);
      }

      output.push(
        mergeItemJson(items[index], {
          githubOk: true,
          githubResult: result,
        }),
      );
    }

    return [output];
  },
};
