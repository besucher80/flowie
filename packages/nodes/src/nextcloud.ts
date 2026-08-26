import type { INodeType } from '@n8n-rebuild/shared';
import { httpFetch, mergeItemJson } from '@n8n-rebuild/shared';

export const nextcloudNode: INodeType = {
  description: {
    displayName: 'Nextcloud',
    name: 'nextcloud',
    group: ['output'],
    description: 'Upload a text file via Nextcloud WebDAV',
    version: 1,
    defaults: { name: 'Nextcloud' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Credential',
        name: 'credentialId',
        type: 'credential',
        credentialTypes: ['nextcloudApi'],
        default: '',
        required: true,
      },
      {
        displayName: 'Remote Path',
        name: 'remotePath',
        type: 'string',
        default: '/n8n-rebuild/demo.txt',
        required: true,
        description: 'Path under the user files root, e.g. /folder/file.txt',
      },
      {
        displayName: 'Content',
        name: 'content',
        type: 'string',
        default: '{{ $json.message }}',
        required: true,
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const credentialId = String(context.getNodeParameter('credentialId', 0) ?? '').trim();
    if (!credentialId) throw new Error('Nextcloud credential is required');
    if (!context.getCredentials) throw new Error('Credential resolver unavailable');

    const credential = await context.getCredentials(credentialId);
    if (credential.type !== 'nextcloudApi') throw new Error('Expected nextcloudApi credential');

    const baseUrl = credential.baseUrl.replace(/\/$/, '');
    const auth = Buffer.from(`${credential.user}:${credential.password}`).toString('base64');

    const output = [];
    for (let index = 0; index < items.length; index++) {
      let remotePath = String(context.getNodeParameter('remotePath', index) ?? '').trim();
      const content = String(context.getNodeParameter('content', index) ?? '');
      if (!remotePath) throw new Error('Remote Path is required');
      if (!remotePath.startsWith('/')) remotePath = `/${remotePath}`;

      const pathSegments = remotePath.split('/').filter(Boolean).map(encodeURIComponent);
      const davUrl = `${baseUrl}/remote.php/dav/files/${encodeURIComponent(credential.user)}/${pathSegments.join('/')}`;

      const response = await httpFetch(davUrl, {
        method: 'PUT',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'text/plain; charset=utf-8',
        },
        body: content,
      });

      if (!response.ok) {
        const errBody = await response.text();
        throw new Error(`Nextcloud upload failed (${response.status}): ${errBody}`);
      }

      output.push(
        mergeItemJson(items[index], {
          nextcloudOk: true,
          nextcloudStatus: response.status,
          nextcloudPath: remotePath,
          nextcloudUrl: davUrl,
        }),
      );
    }

    return [output];
  },
};
