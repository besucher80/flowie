import type { IBinaryKeyData } from '../types/binary.js';

export interface IExpressionContext {
  json: Record<string, unknown>;
  itemIndex: number;
  binary?: IBinaryKeyData;
}

const EXPRESSION_FULL_PATTERN = /^\{\{\s*([^}]+?)\s*\}\}$/;
const EXPRESSION_INLINE_PATTERN = /\{\{\s*([^}]+?)\s*\}\}/g;

function getByPath(obj: Record<string, unknown>, path: string): unknown {
  if (!path) return obj;
  return path.split('.').reduce<unknown>((current, key) => {
    if (current && typeof current === 'object' && key in (current as Record<string, unknown>)) {
      return (current as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

export function evaluateExpression(expression: string, context: IExpressionContext): unknown {
  const expr = expression.trim();

  if (expr === '$json') return context.json;
  if (expr.startsWith('$json.')) return getByPath(context.json, expr.slice(6));
  if (expr === '$binary') return context.binary ?? {};
  if (expr.startsWith('$binary.')) {
    const binaryPath = expr.slice(8);
    const binaryRoot = context.binary ?? {};
    if (!binaryPath.includes('.')) {
      const entry = binaryRoot[binaryPath];
      return entry ? { ...entry, data: `[${entry.data.length} chars base64]` } : undefined;
    }
    const [propertyName, ...rest] = binaryPath.split('.');
    const entry = binaryRoot[propertyName];
    if (!entry) return undefined;
    if (rest[0] === 'data') return `[${entry.data.length} chars base64]`;
    return getByPath(entry as unknown as Record<string, unknown>, rest.join('.'));
  }
  if (expr === '$itemIndex') return context.itemIndex;

  if (expr === 'true') return true;
  if (expr === 'false') return false;

  const numberMatch = expr.match(/^-?\d+(?:\.\d+)?$/);
  if (numberMatch) return Number(expr);

  if (
    (expr.startsWith('"') && expr.endsWith('"')) ||
    (expr.startsWith("'") && expr.endsWith("'"))
  ) {
    return expr.slice(1, -1);
  }

  throw new Error(`Unsupported expression: ${expression}`);
}

export function resolveStringExpressions(value: string, context: IExpressionContext): unknown {
  const fullMatch = value.match(EXPRESSION_FULL_PATTERN);
  if (fullMatch) {
    return evaluateExpression(fullMatch[1], context);
  }

  if (!value.includes('{{')) {
    return value;
  }

  return value.replace(EXPRESSION_INLINE_PATTERN, (_, rawExpression: string) => {
    const result = evaluateExpression(rawExpression, context);
    if (result == null) return '';
    if (typeof result === 'object') return JSON.stringify(result);
    return String(result);
  });
}

export function resolveExpressions(value: unknown, context: IExpressionContext): unknown {
  if (typeof value === 'string') {
    return resolveStringExpressions(value, context);
  }

  if (Array.isArray(value)) {
    return value.map((entry) => resolveExpressions(entry, context));
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
        key,
        resolveExpressions(entry, context),
      ]),
    );
  }

  return value;
}

export function hasExpressions(value: unknown): boolean {
  if (typeof value === 'string') return value.includes('{{');
  if (Array.isArray(value)) return value.some(hasExpressions);
  if (value && typeof value === 'object') {
    return Object.values(value as Record<string, unknown>).some(hasExpressions);
  }
  return false;
}
