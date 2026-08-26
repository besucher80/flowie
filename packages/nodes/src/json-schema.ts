import type { INodeType } from '@n8n-rebuild/shared';
import { mergeItemJson } from '@n8n-rebuild/shared';

type JsonSchema = {
  type?: string;
  required?: string[];
  properties?: Record<string, JsonSchema>;
  items?: JsonSchema;
};

function validateAgainstSchema(data: unknown, schema: JsonSchema, path = '$'): string[] {
  const errors: string[] = [];
  if (!schema || typeof schema !== 'object') return errors;

  if (schema.type === 'object') {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      errors.push(`${path} must be an object`);
      return errors;
    }
    const obj = data as Record<string, unknown>;
    for (const key of schema.required ?? []) {
      if (!(key in obj)) errors.push(`${path}.${key} is required`);
    }
    for (const [key, child] of Object.entries(schema.properties ?? {})) {
      if (key in obj) errors.push(...validateAgainstSchema(obj[key], child, `${path}.${key}`));
    }
    return errors;
  }

  if (schema.type === 'array') {
    if (!Array.isArray(data)) {
      errors.push(`${path} must be an array`);
      return errors;
    }
    if (schema.items) {
      data.forEach((entry, index) => {
        errors.push(...validateAgainstSchema(entry, schema.items!, `${path}[${index}]`));
      });
    }
    return errors;
  }

  if (schema.type === 'string' && typeof data !== 'string') errors.push(`${path} must be a string`);
  if (schema.type === 'number' && typeof data !== 'number') errors.push(`${path} must be a number`);
  if (schema.type === 'boolean' && typeof data !== 'boolean') errors.push(`${path} must be a boolean`);
  if (schema.type === 'null' && data !== null) errors.push(`${path} must be null`);

  return errors;
}

/** Validate item JSON (or a field) against a subset of JSON Schema. */
export const jsonSchemaNode: INodeType = {
  description: {
    displayName: 'JSON Schema',
    name: 'jsonSchema',
    group: ['ai'],
    description: 'Validate JSON against a simple JSON Schema (type/required/properties)',
    version: 1,
    defaults: { name: 'JSON Schema' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Schema (JSON)',
        name: 'schemaJson',
        type: 'json',
        default:
          '{"type":"object","required":["message"],"properties":{"message":{"type":"string"}}}',
        required: true,
      },
      {
        displayName: 'Data Path',
        name: 'dataPath',
        type: 'string',
        default: '',
        description: 'Empty = whole $json. Or a top-level key like "body".',
      },
      {
        displayName: 'Fail on invalid',
        name: 'failOnInvalid',
        type: 'boolean',
        default: true,
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();
    const output = [];

    for (let index = 0; index < items.length; index++) {
      const rawSchema = context.getNodeParameter('schemaJson', index);
      const dataPath = String(context.getNodeParameter('dataPath', index) ?? '').trim();
      const failOnInvalid = Boolean(context.getNodeParameter('failOnInvalid', index) ?? true);

      const schema =
        typeof rawSchema === 'object' && rawSchema
          ? (rawSchema as JsonSchema)
          : (JSON.parse(String(rawSchema ?? '{}')) as JsonSchema);

      const root = items[index]?.json ?? {};
      const data = dataPath ? root[dataPath] : root;
      const errors = validateAgainstSchema(data, schema);

      if (failOnInvalid && errors.length > 0) {
        throw new Error(`JSON Schema validation failed: ${errors.join('; ')}`);
      }

      output.push(
        mergeItemJson(items[index], {
          schemaValid: errors.length === 0,
          schemaErrors: errors,
        }),
      );
    }

    return [output];
  },
};
