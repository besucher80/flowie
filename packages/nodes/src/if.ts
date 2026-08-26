import type { INodeType } from '@n8n-rebuild/shared';

type Operator = 'equals' | 'notEquals' | 'contains' | 'notContains' | 'isEmpty' | 'isNotEmpty';

function getFieldValue(json: Record<string, unknown>, field: string): unknown {
  if (!field) return undefined;
  return field.split('.').reduce<unknown>((current, key) => {
    if (current && typeof current === 'object' && key in (current as Record<string, unknown>)) {
      return (current as Record<string, unknown>)[key];
    }
    return undefined;
  }, json);
}

function evaluateCondition(
  json: Record<string, unknown>,
  field: string,
  operator: Operator,
  compareValue: unknown,
): boolean {
  const fieldValue = getFieldValue(json, field);
  const left = fieldValue == null ? '' : String(fieldValue);
  const right = compareValue == null ? '' : String(compareValue);

  switch (operator) {
    case 'equals':
      return left === right;
    case 'notEquals':
      return left !== right;
    case 'contains':
      return left.includes(right);
    case 'notContains':
      return !left.includes(right);
    case 'isEmpty':
      return left === '';
    case 'isNotEmpty':
      return left !== '';
    default:
      return false;
  }
}

export const ifNode: INodeType = {
  description: {
    displayName: 'If',
    name: 'if',
    group: ['transform'],
    description: 'Route items to true or false branch based on a condition',
    version: 1,
    defaults: { name: 'If' },
    inputs: ['main'],
    outputs: ['true', 'false'],
    properties: [
      {
        displayName: 'Field',
        name: 'field',
        type: 'string',
        default: 'message',
        description: 'Field name on the item JSON (supports dot notation, e.g. user.name)',
        required: true,
      },
      {
        displayName: 'Operator',
        name: 'operator',
        type: 'string',
        default: 'equals',
        description: 'equals | notEquals | contains | notContains | isEmpty | isNotEmpty',
      },
      {
        displayName: 'Value',
        name: 'value',
        type: 'string',
        default: '',
        description: 'Value to compare against. Supports {{ $json.field }} expressions.',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const trueBranch: typeof items = [];
    const falseBranch: typeof items = [];

    items.forEach((item, index) => {
      const field = String(context.getNodeParameter('field', index) ?? '');
      const operator = String(context.getNodeParameter('operator', index) ?? 'equals') as Operator;
      const value = context.getNodeParameter('value', index);

      if (evaluateCondition(item.json, field, operator, value)) {
        trueBranch.push(item);
      } else {
        falseBranch.push(item);
      }
    });

    return [trueBranch, falseBranch];
  },
};
