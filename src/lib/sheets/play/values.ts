/** What may be typed on a sheet, and how a typed value becomes one that is kept. */
import type { Variable } from '../template/types';
import { SHEET_LIMITS, type SheetValue, type SheetValues } from './types';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The value to keep for a variable, from whatever was typed; `undefined` when there is nothing
 * to keep (empty, unticked) or when it cannot be one (a number that is not, a text too long).
 */
export function cleanValue(variable: Pick<Variable, 'type'>, raw: unknown): SheetValue | undefined {
  switch (variable.type) {
    case 'text':
      return typeof raw === 'string' && raw.length > 0 && raw.length <= SHEET_LIMITS.text
        ? raw
        : undefined;
    case 'number':
      return typeof raw === 'number' && Number.isFinite(raw) && Math.abs(raw) <= SHEET_LIMITS.number
        ? raw
        : undefined;
    case 'boolean':
      return raw === true ? true : undefined;
  }
}

/**
 * A number as it is typed: with a comma or a point, spaces between thousands, a true minus sign.
 * `null` for nothing at all (the value is cleared); `undefined` for what is not a number.
 */
export function parseNumber(text: string): number | null | undefined {
  const plain = text
    .replace(/[\s\u00a0\u202f]/g, '')
    .replace('\u2212', '-')
    .replace(',', '.');
  if (plain === '') return null;
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(plain)) return undefined;
  const number = Number(plain);
  return Math.abs(number) <= SHEET_LIMITS.number ? number : undefined;
}

/** The values with one changed; the very same object when nothing changes. */
export function withValue(
  values: SheetValues,
  variableId: string,
  value: SheetValue | undefined
): SheetValues {
  const current = Object.hasOwn(values, variableId) ? values[variableId] : undefined;
  if (current === value) return values;
  const rest = Object.entries(values).filter(([key]) => key !== variableId);
  if (value !== undefined) rest.push([variableId, value]);
  // Not a spread: a key such as `__proto__` must stay data.
  return Object.fromEntries(rest);
}

/** The value of a variable if it is of the right type: a sheet may come from elsewhere. */
export function valueOf(values: SheetValues, variable: Pick<Variable, 'id' | 'type'>) {
  const value = Object.hasOwn(values, variable.id) ? values[variable.id] : undefined;
  return cleanValue(variable, value);
}

/**
 * Values read from a database or a file: what is not a text, a number or a tick is dropped, and
 * so are the keys of no use. A key the template no longer has is kept, so that nothing is lost
 * by reading (7.8 decides what becomes of it).
 */
export function parseValues(raw: unknown): SheetValues {
  if (!isRecord(raw)) return {};
  const entries: [string, SheetValue][] = [];
  let count = 0;
  for (const [key, value] of Object.entries(raw)) {
    if (key.length === 0 || key.length > SHEET_LIMITS.key) continue;
    const fits =
      (typeof value === 'string' && value.length > 0 && value.length <= SHEET_LIMITS.text) ||
      (typeof value === 'number' &&
        Number.isFinite(value) &&
        Math.abs(value) <= SHEET_LIMITS.number) ||
      value === true;
    if (!fits || count >= SHEET_LIMITS.values) continue;
    entries.push([key, value]);
    count++;
  }
  // Not an assignment: a key such as `__proto__` must stay data.
  return Object.fromEntries(entries);
}
