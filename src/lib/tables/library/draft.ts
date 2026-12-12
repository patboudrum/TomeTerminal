/**
 * A table being edited: every field as typed, so that nothing is lost or rewritten while the
 * player types. Pure, hence testable.
 */
import { tableDie } from '../die';
import { TableError } from '../errors';
import { findLoop } from '../links';
import { parseTable } from '../parse';
import { TABLE_FORMAT, type Table, type TableLink } from '../types';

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
  links: DraftLink[];
}

export interface DraftLink {
  readonly key: string;
  /** Id of the table linked to; empty while none is chosen. */
  table: string;
  times: string;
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
  | { readonly kind: 'folder' | 'tags' }
  /** Names of the tables of a loop, from this one back to itself. */
  | { readonly kind: 'loop'; readonly path: readonly string[] }
  | { readonly kind: 'table'; readonly error: TableError };

export const newLink = (table = '', times = 1): DraftLink => ({
  key: crypto.randomUUID(),
  table,
  times: String(times)
});

const emptyEntry = (): DraftEntry => ({
  key: crypto.randomUUID(),
  weight: '1',
  from: '',
  to: '',
  text: '',
  links: []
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

const draftLinks = (links: readonly TableLink[] = []): DraftLink[] =>
  links.map(({ table, times }) => newLink(table, times));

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
        ? table.entries.map(({ from, to, text, links }) => ({
            ...emptyEntry(),
            from: String(from),
            to: to === from ? '' : String(to),
            text,
            links: draftLinks(links)
          }))
        : table.entries.map(({ weight, text, links }) => ({
            ...emptyEntry(),
            weight: String(weight),
            text,
            links: draftLinks(links)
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
  entries: entries.map(({ weight, from, to, text, links }) => {
    const content = {
      text,
      links: links.map(({ table, times }) => ({ table, times: typedNumber(times) }))
    };
    return mode === 'range'
      ? { from: typedNumber(from), to: typedNumber(to), ...content }
      : { weight: typedNumber(weight), ...content };
  })
});

/** The first reason why a draft cannot be saved; `others` are the tables it may link to. */
export function checkDraft(draft: TableDraft, others: readonly Table[] = []): DraftProblem | null {
  let table: Table;
  try {
    table = parseTable(definition(draft));
  } catch (error) {
    if (!(error instanceof TableError)) throw error;
    return { kind: 'table', error };
  }
  const path = findLoop(table, others);
  if (path) return { kind: 'loop', path };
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
  // Rerolls of the original become rerolls of the copy.
  const entries = table.entries.map((entry) =>
    entry.links
      ? {
          ...entry,
          links: entry.links.map((link) =>
            link.table === table.id ? { ...link, table: id } : link
          )
        }
      : entry
  );
  return {
    table: parseTable({ ...table, id, name, entries }),
    folder,
    tags,
    favorite: false,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString()
  };
}
