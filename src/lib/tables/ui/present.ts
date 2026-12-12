/** What the screen says about tables and their problems. Pure, hence testable. */
import { errorKey as diceErrorKey } from '$lib/dice/ui/present';
import { DiceError } from '$lib/dice/errors';
import type { MessageKey, MessageValues } from '$lib/i18n';
import type { TableError, TableErrorCode } from '../errors';
import type { DraftProblem } from '../library/draft';
import type { RangeEntry } from '../types';

export const rangeLabel = ({ from, to }: Pick<RangeEntry, 'from' | 'to'>): string =>
  from === to ? String(from) : `${from}–${to}`;

export interface Message {
  readonly key: MessageKey;
  readonly values?: MessageValues;
}

const FIELDS = ['name', 'weight', 'from', 'to', 'text', 'dice'] as const;
type Field = (typeof FIELDS)[number];
const isField = (field: string | undefined): field is Field =>
  FIELDS.some((known) => known === field);

/** Codes the editor can meet besides a bad field; anything else is just an invalid table. */
const CODES: Partial<Record<TableErrorCode, MessageKey>> = {
  noEntries: 'tables.error.noEntries',
  tooManyEntries: 'tables.error.tooManyEntries',
  unsupportedDice: 'tables.error.unsupportedDice',
  tooManyValues: 'tables.error.tooManyValues',
  invalidRange: 'tables.error.invalidRange',
  overlap: 'tables.error.overlap',
  gap: 'tables.error.gap'
};

function tableMessage({ code, field, entry, value, cause }: TableError): Message {
  // Entries are numbered from 1 on screen.
  const values: MessageValues = {
    ...(entry === undefined ? {} : { entry: entry + 1 }),
    ...(value === undefined ? {} : { value })
  };
  if (code === 'invalidDice' && cause instanceof DiceError) {
    return { key: diceErrorKey(cause.code), values: { position: cause.position + 1 } };
  }
  if (code === 'invalidField' && isField(field)) return { key: `tables.error.${field}`, values };
  return { key: CODES[code] ?? 'tables.error.invalid', values };
}

export function problemMessage(problem: DraftProblem): Message {
  return problem.kind === 'table'
    ? tableMessage(problem.error)
    : { key: `tables.error.${problem.kind}` };
}

/** The `data-field` of the form to put right, when there is one. */
export function problemField(problem: DraftProblem): string | undefined {
  if (problem.kind !== 'table') return problem.kind;
  const { code, field, entry } = problem.error;
  if (code === 'invalidDice' || code === 'unsupportedDice' || code === 'tooManyValues') {
    return 'dice';
  }
  if (entry === undefined) return field;
  // A range that does not fit is corrected where it starts.
  return `${field ?? 'from'}-${entry}`;
}
