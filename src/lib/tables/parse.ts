/**
 * Validation of a table as data. Tables will be imported from files, so nothing is trusted and
 * the result is a fresh object holding only the known fields.
 */
import { tableDie } from './die';
import { TableError } from './errors';
import { rerolls } from './links';
import {
  TABLE_FORMAT,
  TABLE_LIMITS,
  type RangeEntry,
  type Table,
  type TableLink,
  type WeightedEntry
} from './types';

const ID = /^[a-z0-9][a-z0-9._-]{0,99}$/i;

type Fields = Record<string, unknown>;

function object(value: unknown, field: string, entry?: number): Fields {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TableError('invalidField', { field, entry });
  }
  return value as Fields;
}

/** Trimmed, not blank and no longer than `max`. */
function text(value: unknown, max: number, field: string, entry?: number): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed || trimmed.length > max) throw new TableError('invalidField', { field, entry });
  return trimmed;
}

function wholeNumber(value: unknown, field: string, entry: number): number {
  if (!Number.isSafeInteger(value)) throw new TableError('invalidField', { field, entry });
  return value as number;
}

function link(data: unknown, index: number): TableLink {
  const fields = object(data, 'links', index);
  const { table, times = 1 } = fields;
  if (
    typeof table !== 'string' ||
    !ID.test(table) ||
    !Number.isSafeInteger(times) ||
    (times as number) < 1 ||
    (times as number) > TABLE_LIMITS.times
  ) {
    throw new TableError('invalidField', { field: 'links', entry: index });
  }
  return { table, times: times as number };
}

/** The text and the links of an entry: one of the two at least. */
function content(fields: Fields, index: number): { text: string; links?: TableLink[] } {
  const { links = [] } = fields;
  if (!Array.isArray(links) || links.length > TABLE_LIMITS.links) {
    throw new TableError('invalidField', { field: 'links', entry: index });
  }
  if (links.length === 0) {
    return { text: text(fields.text, TABLE_LIMITS.text, 'text', index) };
  }
  const blank = typeof fields.text !== 'string' || !fields.text.trim();
  return {
    text: blank ? '' : text(fields.text, TABLE_LIMITS.text, 'text', index),
    links: links.map((data) => link(data, index))
  };
}

function weightedEntry(data: unknown, index: number): WeightedEntry {
  const fields = object(data, 'entries', index);
  const weight = wholeNumber(fields.weight ?? 1, 'weight', index);
  if (weight < 1 || weight > TABLE_LIMITS.weight) {
    throw new TableError('invalidField', { field: 'weight', entry: index });
  }
  return { weight, ...content(fields, index) };
}

function rangeEntry(data: unknown, index: number): RangeEntry {
  const fields = object(data, 'entries', index);
  const from = wholeNumber(fields.from, 'from', index);
  // A single result may be written with `from` alone.
  const to = wholeNumber(fields.to ?? from, 'to', index);
  return { from, to, ...content(fields, index) };
}

/** Each result of the die belongs to exactly one entry. */
function checkCoverage(entries: readonly RangeEntry[], values: readonly number[]): void {
  const possible = new Set(values);
  const covered = new Set<number>();
  entries.forEach(({ from, to }, entry) => {
    if (from > to || !possible.has(from) || !possible.has(to)) {
      throw new TableError('invalidRange', { entry });
    }
    for (const value of values) {
      if (value < from || value > to) continue;
      if (covered.has(value)) throw new TableError('overlap', { entry, value });
      covered.add(value);
    }
  });
  const value = values.find((candidate) => !covered.has(candidate));
  if (value !== undefined) throw new TableError('gap', { value });
}

/** A reroll draws again among the entries that do not reroll: there has to be one. */
function checkRerolls(table: Table): Table {
  if (table.entries.every((entry) => rerolls(entry, table.id))) {
    throw new TableError('endlessReroll');
  }
  return table;
}

/** Validates untrusted data; throws `TableError` on the first problem. */
export function parseTable(data: unknown): Table {
  const table = object(data, 'table');
  if (table.format !== TABLE_FORMAT) throw new TableError('unsupportedFormat');
  const { id, mode, entries } = table;
  if (typeof id !== 'string' || !ID.test(id)) {
    throw new TableError('invalidField', { field: 'id' });
  }
  const name = text(table.name, TABLE_LIMITS.name, 'name');
  if (mode !== 'weighted' && mode !== 'range') {
    throw new TableError('invalidField', { field: 'mode' });
  }
  if (!Array.isArray(entries)) throw new TableError('invalidField', { field: 'entries' });
  if (entries.length === 0) throw new TableError('noEntries');
  if (entries.length > TABLE_LIMITS.entries) throw new TableError('tooManyEntries');

  const base = { format: TABLE_FORMAT, id, name } as const;
  if (mode === 'weighted') {
    return checkRerolls({ ...base, mode, entries: entries.map(weightedEntry) });
  }
  if (typeof table.dice !== 'string') throw new TableError('invalidField', { field: 'dice' });
  const die = tableDie(table.dice);
  const ranges = entries.map(rangeEntry);
  checkCoverage(ranges, die.values);
  return checkRerolls({ ...base, mode, dice: die.notation, entries: ranges });
}
