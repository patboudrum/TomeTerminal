/**
 * What importing a file would change in the library. Pure: the screen shows it before anything
 * is written, and the main window makes it again from the library as it is then.
 */
import { TableError } from '../errors';
import { findLoop } from '../links';
import { FILING_LIMITS, splitTags, type StoredTable } from '../library/draft';
import { parseTable } from '../parse';
import { TABLE_FORMAT, TABLE_LIMITS, type Table } from '../types';
import { ExchangeError, type Candidate, type Failure, type ReadResult } from './types';

export interface ImportOptions {
  /** For every table; empty keeps what the file says. */
  readonly folder: string;
  /** Added to every table, separated by commas. */
  readonly tags: string;
  /** What to do with a table the library already has. */
  readonly conflict: 'copy' | 'replace';
}

export interface ImportPlan {
  readonly added: readonly StoredTable[];
  readonly replaced: readonly { readonly before: StoredTable; readonly after: StoredTable }[];
  /** Tables of the file the library already has, whatever is done with them. */
  readonly existing: number;
  /** Names of those left alone, being identical. */
  readonly unchanged: readonly string[];
  readonly failures: readonly Failure[];
  /** Names of links that lead nowhere sure: they stay in the text. */
  readonly unresolved: readonly string[];
  /** Links to a table that neither the file nor the library has. */
  readonly missing: number;
  /** A loop the import would close; nothing can be imported then. */
  readonly loop: readonly string[] | null;
}

const ID = /^[a-z0-9][a-z0-9._-]{0,99}$/i;

type Fields = Record<string, unknown>;

interface Item {
  readonly candidate: Candidate;
  readonly name: string;
  /** Id written in the file. */
  readonly written: string | undefined;
  /** The table of the library it stands for. */
  readonly before: StoredTable | undefined;
  /** Its id if it is not left alone. */
  readonly id: string;
}

/** An item turned into a table of the library, or why it cannot be. */
type Built =
  | { readonly after: StoredTable; readonly same: boolean }
  | { readonly error: TableError | ExchangeError };

const nameOf = (data: Fields) => (typeof data.name === 'string' ? data.name.trim() : '');

/** The only element of a list, if it has just one. */
const only = <T>(list: readonly T[]): T | undefined => (list.length === 1 ? list[0] : undefined);

/** A file without ids is matched by name, when that names a single table. */
function match(data: Fields, library: readonly StoredTable[]): StoredTable | undefined {
  if (typeof data.id === 'string') return library.find((stored) => stored.table.id === data.id);
  return only(library.filter((stored) => stored.table.name === nameOf(data)));
}

/** Turns named links into ids; a name that cannot be settled goes back into the text. */
function resolveLinks(
  data: Fields,
  find: (name: string) => string | undefined,
  retarget: ReadonlyMap<string, string>,
  unresolved: Set<string>
): unknown {
  if (!Array.isArray(data.entries)) return data.entries;
  return data.entries.map((entry: unknown) => {
    const fields = entry as Fields | null;
    if (!Array.isArray(fields?.links)) return entry;
    const lost: string[] = [];
    const links = fields.links.flatMap((link: unknown) => {
      const { table, name, times } = (link ?? {}) as Fields;
      if (typeof name !== 'string') {
        // A table copied under another id takes the links that pointed at it in the file.
        const copy = typeof table === 'string' ? retarget.get(table) : undefined;
        return [copy ? { table: copy, times } : link];
      }
      const id = find(name);
      if (id) return [{ table: id, times }];
      unresolved.add(name);
      lost.push(`[[${name}]]${Number(times) > 1 ? ` ×${times}` : ''}`);
      return [];
    });
    return { ...fields, text: [fields.text, ...lost].filter(Boolean).join(' '), links };
  });
}

const filing = ({ folder, tags }: StoredTable) => JSON.stringify([folder, tags]);

export function planImport(
  read: ReadResult,
  library: readonly StoredTable[],
  { folder, tags, conflict }: ImportOptions,
  copyName: (name: string) => string,
  /** Ids no new table may take: those of the tables in the trash, which can come back. */
  reserved: Iterable<string> = [],
  now: Date = new Date(),
  newId: () => string = () => crypto.randomUUID()
): ImportPlan {
  const taken = new Set([...reserved, ...library.map((stored) => stored.table.id)]);
  const matched = new Set<StoredTable>();
  const items: Item[] = read.candidates.map((candidate) => {
    const { data } = candidate;
    const written = typeof data.id === 'string' && ID.test(data.id) ? data.id : undefined;
    const found = match(data, library);
    // Two tables of the file cannot stand for the same one.
    const before = found && !matched.has(found) ? found : undefined;
    if (before) matched.add(before);
    let id: string;
    if (before) id = conflict === 'replace' ? before.table.id : newId();
    else id = written && !taken.has(written) ? written : newId();
    taken.add(id);
    return { candidate, name: nameOf(data), written, before, id };
  });
  const date = now.toISOString();

  /** `unchanged` are those left as the library has them, hence under its id. */
  function build(unchanged: ReadonlySet<Item>, unresolved: Set<string>): Built[] {
    const idOf = (item: Item) => (unchanged.has(item) ? item.before!.table.id : item.id);
    const retarget = new Map<string, string>();
    for (const item of items) {
      const from = item.written ?? item.before?.table.id;
      if (from && !retarget.has(from)) retarget.set(from, idOf(item));
    }
    const find = (name: string): string | undefined => {
      const inFile = items.filter((item) => item.name === name);
      if (inFile.length > 0) return inFile.length === 1 ? idOf(inFile[0]!) : undefined;
      return only(library.filter((stored) => stored.table.name === name))?.table.id;
    };

    return items.map((item): Built => {
      const { candidate, name, before } = item;
      const kept = unchanged.has(item);
      const copied = before !== undefined && conflict === 'copy' && !kept;
      const filed = folder.trim() || candidate.folder.trim() || (before?.folder ?? '');
      const labels = splitTags(
        [...(candidate.tags.length ? candidate.tags : (before?.tags ?? [])), tags].join(',')
      );
      let table: Table;
      try {
        table = parseTable({
          ...candidate.data,
          format: candidate.data.format ?? TABLE_FORMAT,
          id: idOf(item),
          name: copied ? copyName(name.slice(0, TABLE_LIMITS.name - 20)) : name,
          entries: resolveLinks(candidate.data, find, retarget, unresolved)
        });
      } catch (error) {
        // Parsing throws nothing else.
        return { error: error as TableError };
      }
      if (
        filed.length > FILING_LIMITS.folder ||
        labels.length > FILING_LIMITS.tags ||
        labels.some((tag) => tag.length > FILING_LIMITS.tag)
      ) {
        return { error: new ExchangeError('badFiling') };
      }
      const after: StoredTable = {
        table,
        folder: filed,
        tags: labels,
        favorite: before && !copied ? before.favorite : false,
        createdAt: before && !copied ? before.createdAt : date,
        updatedAt: date
      };
      // The same table again. Keeping both is about tables, not about where they are filed.
      const same =
        before !== undefined &&
        JSON.stringify(table) === JSON.stringify(before.table) &&
        (conflict === 'copy' || filing(after) === filing(before));
      return { after, same };
    });
  }

  // A table that links to one that gets a new id is not the same any more: repeat until settled.
  let unchanged: ReadonlySet<Item> = new Set(items.filter((item) => item.before));
  let built: Built[];
  let unresolved: Set<string>;
  for (;;) {
    unresolved = new Set();
    built = build(unchanged, unresolved);
    const still = new Set(
      items.filter((item, index) => {
        const result = built[index]!;
        return unchanged.has(item) && 'after' in result && result.same;
      })
    );
    if (still.size === unchanged.size) break;
    unchanged = still;
  }

  const added: StoredTable[] = [];
  const replaced: { before: StoredTable; after: StoredTable }[] = [];
  const left: string[] = [];
  const failures: Failure[] = [...read.failures];
  items.forEach((item, index) => {
    const result = built[index]!;
    if ('error' in result) failures.push({ name: item.name, error: result.error });
    else if (unchanged.has(item)) left.push(item.name);
    else if (item.before && conflict === 'replace') {
      replaced.push({ before: item.before, after: result.after });
    } else added.push(result.after);
  });

  const next = new Map(library.map((stored) => [stored.table.id, stored.table]));
  const incoming = [...added, ...replaced.map(({ after }) => after)].map(({ table }) => table);
  for (const table of incoming) next.set(table.id, table);
  let loop: string[] | null = null;
  for (const table of incoming) loop ??= findLoop(table, [...next.values()]);
  const missing = incoming
    .flatMap((table) => table.entries.flatMap((entry) => entry.links ?? []))
    .filter((link) => !next.has(link.table)).length;

  return {
    added,
    replaced,
    existing: items.filter((item) => item.before).length,
    unchanged: left,
    failures,
    unresolved: [...unresolved],
    missing,
    loop
  };
}
