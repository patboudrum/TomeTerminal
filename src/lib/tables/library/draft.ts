/**
 * A table being edited: every field as typed, so that nothing is lost or rewritten while the
 * player types. Pure, hence testable.
 */
import { tableDie } from '../die';
import { TableError } from '../errors';
import { parseTable } from '../parse';
import { TABLE_FORMAT, type Table } from '../types';

/** A table of the library: the table itself, which can be shared, and how the player files it. */
export interface StoredTable {
  readonly table: Table;
  /** Empty for none. */
  readonly folder: string;
  readonly tags: readonly string[];
  readonly favorite: boolean;
  /** ISO 8601. */
  readonly createdAt: string;
  readonly updatedAt: string;
}

export const FILING_LIMITS = { folder: 60, tags: 10, tag: 30 } as const;

export interface DraftEntry {
  /** Identifies the row while it is edited; not saved. */
  readonly key: string;
  weight: string;
  from: string;
  to: string;
  text: string;
}

export interface TableDraft {
  readonly id: string;
  readonly isNew: boolean;
  name: string;
  folder: string;
  /** Separated by commas. */
  tags: string;
  mode: Table['mode'];
  dice: string;
  entries: DraftEntry[];
}

export type DraftProblem =
  { readonly kind: 'folder' | 'tags' } | { readonly kind: 'table'; readonly error: TableError };

const emptyEntry = (): DraftEntry => ({
  key: crypto.randomUUID(),
  weight: '1',
  from: '',
  to: '',
  text: ''
});

export function newDraft(): TableDraft {
  return {
    id: crypto.randomUUID(),
    isNew: true,
    name: '',
    folder: '',
    tags: '',
    mode: 'weighted',
    dice: '1d6',
    entries: [emptyEntry()]
  };
}

export function draftFrom({ table, folder, tags }: StoredTable): TableDraft {
  return {
    id: table.id,
    isNew: false,
    name: table.name,
    folder,
    tags: tags.join(', '),
    mode: table.mode,
    dice: table.mode === 'range' ? table.dice : '1d6',
    entries:
      table.mode === 'range'
        ? table.entries.map(({ from, to, text }) => ({
            ...emptyEntry(),
            from: String(from),
            to: to === from ? '' : String(to),
            text
          }))
        : table.entries.map(({ weight, text }) => ({
            ...emptyEntry(),
            weight: String(weight),
            text
          }))
  };
}

const typedNumber = (typed: string): number | undefined =>
  typed.trim() === '' ? undefined : Number(typed);

/** A new row; in a range table, it starts at the first result of the die that no row covers. */
export function nextEntry({ mode, dice, entries }: TableDraft): DraftEntry {
  const entry = emptyEntry();
  if (mode !== 'range') return entry;
  let values: readonly number[];
  try {
    values = tableDie(dice).values;
  } catch {
    return entry;
  }
  const free = values.find(
    (value) =>
      !entries.some(({ from, to }) => {
        const low = typedNumber(from);
        return low !== undefined && value >= low && value <= (typedNumber(to) ?? low);
      })
  );
  return free === undefined ? entry : { ...entry, from: String(free) };
}

/** Each tag once, whatever its case. */
export function splitTags(typed: string): string[] {
  const tags = new Map<string, string>();
  for (const part of typed.split(',')) {
    const tag = part.trim();
    if (tag && !tags.has(tag.toLowerCase())) tags.set(tag.toLowerCase(), tag);
  }
  return [...tags.values()];
}

const definition = ({ id, name, mode, dice, entries }: TableDraft) => ({
  format: TABLE_FORMAT,
  id,
  name,
  mode,
  dice,
  entries: entries.map(({ weight, from, to, text }) =>
    mode === 'range'
      ? { from: typedNumber(from), to: typedNumber(to), text }
      : { weight: typedNumber(weight), text }
  )
});

/** The first reason why a draft cannot be saved. */
export function checkDraft(draft: TableDraft): DraftProblem | null {
  try {
    parseTable(definition(draft));
  } catch (error) {
    if (!(error instanceof TableError)) throw error;
    return { kind: 'table', error };
  }
  if (draft.folder.trim().length > FILING_LIMITS.folder) return { kind: 'folder' };
  const tags = splitTags(draft.tags);
  if (tags.length > FILING_LIMITS.tags || tags.some((tag) => tag.length > FILING_LIMITS.tag)) {
    return { kind: 'tags' };
  }
  return null;
}

/** The table a draft becomes, over the existing one if any; throws on an invalid draft. */
export function fromDraft(
  draft: TableDraft,
  existing?: StoredTable,
  now: Date = new Date()
): StoredTable {
  if (checkDraft(draft)) throw new Error('Invalid table');
  return {
    table: parseTable(definition(draft)),
    folder: draft.folder.trim(),
    tags: splitTags(draft.tags),
    favorite: existing?.favorite ?? false,
    createdAt: existing?.createdAt ?? now.toISOString(),
    updatedAt: now.toISOString()
  };
}

/** A copy under another identity and name; it is not a favorite yet. */
export function copyOf(
  { table, folder, tags }: StoredTable,
  id: string,
  name: string,
  now: Date = new Date()
): StoredTable {
  return {
    table: parseTable({ ...table, id, name }),
    folder,
    tags,
    favorite: false,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString()
  };
}
