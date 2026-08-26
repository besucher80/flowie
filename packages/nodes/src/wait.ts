import type { INodeType } from '@n8n-rebuild/shared';

const UNIT_MS: Record<string, number> = {
  seconds: 1000,
  minutes: 60_000,
};

const MAX_WAIT_MS = 5 * 60_000;

export const waitNode: INodeType = {
  description: {
    displayName: 'Wait',
    name: 'wait',
    group: ['transform'],
    description: 'Pause execution for a duration (up to 5 minutes; long waits use Redis delay keys)',
    version: 1,
    defaults: { name: 'Wait' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Amount',
        name: 'amount',
        type: 'number',
        default: 5,
        description: 'How long to wait',
      },
      {
        displayName: 'Unit',
        name: 'unit',
        type: 'string',
        default: 'seconds',
        description: 'seconds or minutes',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const amount = Number(context.getNodeParameter('amount', 0) ?? 5);
    const unit = String(context.getNodeParameter('unit', 0) ?? 'seconds').toLowerCase();
    const multiplier = UNIT_MS[unit] ?? UNIT_MS.seconds;
    const waitMs = Math.min(Math.max(0, Math.floor(amount * multiplier)), MAX_WAIT_MS);

    if (waitMs > 0) {
      if (context.wait) {
        await context.wait(waitMs);
      } else {
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
    }

    return [
      items.map((item) => ({
        json: {
          ...item.json,
          waitedMs: waitMs,
          waitedUntil: new Date().toISOString(),
        },
        ...(item.binary ? { binary: item.binary } : {}),
      })),
    ];
  },
};
