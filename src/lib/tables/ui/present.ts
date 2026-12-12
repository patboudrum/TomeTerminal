/** What the screen says about tables and their problems. Pure, hence testable. */
import { errorKey as diceErrorKey } from '$lib/dice/ui/present';
import { DiceError } from '$lib/dice/errors';
import type { MessageKey, MessageValues } from '$lib/i18n';
import { TableError, type TableErrorCode } from '../errors';
import { ExchangeError } from '../exchange/types';
import type { DraftProblem } from '../library/draft';
import type { DrawResult, RangeEntry } from '../types';

export const rangeLabel = ({ from, to }: Pick<RangeEntry, 'from' | 'to'>): string =>
  from === to ? String(from) : `${from}–${to}`;

export interface Message {
  readonly key: MessageKey;
  readonly values?: MessageValues;
}

const FIELDS = ['name', 'weight', 'from', 'to', 'text', 'links', 'dice'] as const;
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
  gap: 'tables.error.gap',
  endlessReroll: 'tables.error.endlessReroll'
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
  if (problem.kind === 'table') return tableMessage(problem.error);
  if (problem.kind === 'loop') {
    return { key: 'tables.error.loop', values: { path: problem.path.join(' → ') } };
  }
  return { key: `tables.error.${problem.kind}` };
}

/** Why a file, or a table of it, cannot be imported. */
export function importMessage(error: unknown): Message {
  if (error instanceof TableError) return tableMessage(error);
  if (error instanceof ExchangeError) {
    return {
      key: `tables.import.error.${error.code}`,
      // A file read by the line says which one.
      ...(error.line === undefined ? {} : { values: { line: error.line } })
    };
  }
  // What the system says when the file cannot be opened.
  if (error === 'tooLarge') return { key: 'tables.import.error.tooLarge' };
  return { key: 'tables.import.error.system' };
}

/** Places of the entries of a table that a draw picked, links included. */
export function drawnEntries(
  results: readonly DrawResult[],
  tableId: string,
  texts: readonly string[]
): Set<number> {
  const found = new Set<number>();
  const visit = (result: DrawResult) => {
    // Marked only while the entry drawn is still the one at that place.
    if (result.tableId === tableId && texts[result.entry] === result.text) {
      found.add(result.entry);
    }
    for (const item of result.followed) if (item.kind === 'drawn') visit(item.result);
  };
  results.forEach(visit);
  return found;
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
