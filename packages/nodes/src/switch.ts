import type { INodeType, INodeExecutionData } from '@n8n-rebuild/shared';

interface SwitchRule {
  value: string;
  output: string;
}

function getFieldValue(json: Record<string, unknown>, field: string): unknown {
  if (!field) return undefined;
  return field.split('.').reduce<unknown>((current, key) => {
    if (current && typeof current === 'object' && key in (current as Record<string, unknown>)) {
      return (current as Record<string, unknown>)[key];
    }
    return undefined;
  }, json);
}

function parseRules(raw: unknown): SwitchRule[] {
  if (Array.isArray(raw)) return raw as SwitchRule[];
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as SwitchRule[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export const switchNode: INodeType = {
  description: {
    displayName: 'Switch',
    name: 'switch',
    group: ['transform'],
    description: 'Route items to different outputs based on field value',
    version: 1,
    defaults: { name: 'Switch' },
    inputs: ['main'],
    outputs: ['0', '1', '2', 'default'],
    properties: [
      {
        displayName: 'Field',
        name: 'field',
        type: 'string',
        default: 'status',
        description: 'Field name on the item JSON (supports dot notation)',
        required: true,
      },
      {
        displayName: 'Rules (JSON)',
        name: 'rules',
        type: 'json',
        default:
          '[{"value":"active","output":"0"},{"value":"pending","output":"1"},{"value":"done","output":"2"}]',
        description: 'Array of { "value": "...", "output": "0"|"1"|"2" }',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const field = String(context.getNodeParameter('field') ?? 'status');
    const rules = parseRules(context.getNodeParameter('rules'));

    const buckets: Record<string, INodeExecutionData[]> = {
      '0': [],
      '1': [],
      '2': [],
      default: [],
    };

    for (const item of items) {
      const fieldValue = String(getFieldValue(item.json, field) ?? '');
      const rule = rules.find((r) => r.value === fieldValue);
      const outputKey = rule?.output && rule.output in buckets ? rule.output : 'default';
      buckets[outputKey].push(item);
    }

    return [buckets['0'], buckets['1'], buckets['2'], buckets.default];
  },
};
