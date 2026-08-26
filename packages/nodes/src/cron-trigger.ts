import type { INodeType } from '@n8n-rebuild/shared';

export const cronTrigger: INodeType = {
  description: {
    displayName: 'Schedule (Cron)',
    name: 'cronTrigger',
    group: ['trigger'],
    description: 'Starts the workflow on a cron schedule',
    version: 1,
    defaults: { name: 'Schedule Trigger' },
    inputs: [],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Cron Expression',
        name: 'cronExpression',
        type: 'string',
        default: '*/5 * * * *',
        description: 'Cron syntax, e.g. "0 * * * *" (every hour) or "*/5 * * * *" (every 5 min)',
        required: true,
      },
      {
        displayName: 'Timezone',
        name: 'timezone',
        type: 'string',
        default: 'Europe/Berlin',
        description: 'IANA timezone (informational for now)',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    return [items.length > 0 ? items : [{ json: {} }]];
  },
};
