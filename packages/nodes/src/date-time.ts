import type { INodeType } from '@n8n-rebuild/shared';

type DateAction = 'format' | 'add' | 'now';

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function formatDate(date: Date, pattern: string): string {
  const map: Record<string, string> = {
    YYYY: String(date.getUTCFullYear()),
    MM: pad(date.getUTCMonth() + 1),
    DD: pad(date.getUTCDate()),
    HH: pad(date.getUTCHours()),
    mm: pad(date.getUTCMinutes()),
    ss: pad(date.getUTCSeconds()),
  };

  return pattern.replace(/YYYY|MM|DD|HH|mm|ss/g, (token) => map[token] ?? token);
}

function resolveInputDate(raw: unknown): Date {
  if (raw == null || raw === '') return new Date();
  if (typeof raw === 'number') return new Date(raw);
  const parsed = new Date(String(raw));
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid date: ${String(raw)}`);
  }
  return parsed;
}

export const dateTimeNode: INodeType = {
  description: {
    displayName: 'Date & Time',
    name: 'dateTime',
    group: ['transform'],
    description: 'Format or shift dates on items',
    version: 1,
    defaults: { name: 'Date & Time' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Action',
        name: 'action',
        type: 'string',
        default: 'now',
        description: 'now | format | add',
      },
      {
        displayName: 'Input Field',
        name: 'inputField',
        type: 'string',
        default: '',
        description: 'Source date field (empty = current time). Used by format/add.',
      },
      {
        displayName: 'Output Field',
        name: 'outputField',
        type: 'string',
        default: 'date',
        description: 'Field to write the result into',
      },
      {
        displayName: 'Format',
        name: 'format',
        type: 'string',
        default: 'YYYY-MM-DD HH:mm:ss',
        description: 'Tokens: YYYY MM DD HH mm ss (UTC)',
      },
      {
        displayName: 'Amount',
        name: 'amount',
        type: 'number',
        default: 1,
        description: 'Amount to add when action=add',
      },
      {
        displayName: 'Unit',
        name: 'unit',
        type: 'string',
        default: 'days',
        description: 'seconds | minutes | hours | days',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();

    const output = items.map((item, index) => {
      const action = String(context.getNodeParameter('action', index) ?? 'now') as DateAction;
      const inputField = String(context.getNodeParameter('inputField', index) ?? '');
      const outputField = String(context.getNodeParameter('outputField', index) ?? 'date');
      const format = String(
        context.getNodeParameter('format', index) ?? 'YYYY-MM-DD HH:mm:ss',
      );

      let date =
        action === 'now'
          ? new Date()
          : resolveInputDate(inputField ? item.json[inputField] : undefined);

      if (action === 'add') {
        const amount = Number(context.getNodeParameter('amount', index) ?? 0);
        const unit = String(context.getNodeParameter('unit', index) ?? 'days');
        const ms =
          unit === 'seconds'
            ? amount * 1000
            : unit === 'minutes'
              ? amount * 60_000
              : unit === 'hours'
                ? amount * 3_600_000
                : amount * 86_400_000;
        date = new Date(date.getTime() + ms);
      }

      const value =
        action === 'format' || action === 'now' || action === 'add'
          ? formatDate(date, format)
          : date.toISOString();

      return {
        json: {
          ...item.json,
          [outputField]: value,
          [`${outputField}Iso`]: date.toISOString(),
        },
        binary: item.binary,
      };
    });

    return [output];
  },
};
