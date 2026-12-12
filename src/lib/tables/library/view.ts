/** Which tables the list shows, and in what order. Pure, hence testable. */
import { fold } from '$lib/commands/search';
import type { StoredTable } from './draft';

export interface Filter {
  readonly query: string;
  readonly favoritesOnly: boolean;
  /** Checked tags; none means no filtering. */
  readonly tags: readonly string[];
}

/** Stands for the tables without any tag: no real tag is empty. */
export const UNTAGGED = '';

export interface FolderGroup {
  /** Empty for the tables outside any folder. */
  readonly folder: string;
  readonly tables: readonly StoredTable[];
}

const collator = (locale: string) =>
  new Intl.Collator(locale, { sensitivity: 'base', numeric: true }).compare;

/** Favorites first, then by name as the language sorts it. */
export function sortTables(tables: readonly StoredTable[], locale: string): StoredTable[] {
  const compare = collator(locale);
  return [...tables].sort(
    (a, b) => Number(b.favorite) - Number(a.favorite) || compare(a.table.name, b.table.name)
  );
}

export function folderNames(tables: readonly StoredTable[], locale: string): string[] {
  const names = new Set(tables.map((stored) => stored.folder).filter(Boolean));
  return [...names].sort(collator(locale));
}

const tagsOf = ({ tags }: StoredTable): readonly string[] => (tags.length > 0 ? tags : [UNTAGGED]);

const sameTag = (tag: string) => tag.toLowerCase();

/** Each tag in use once, whatever its case, by name; then `UNTAGGED` when a table has none. */
export function tagNames(tables: readonly StoredTable[], locale: string): string[] {
  const names = new Map<string, string>();
  for (const tag of tables.flatMap(tagsOf)) {
    if (!names.has(sameTag(tag))) names.set(sameTag(tag), tag);
  }
  const untagged = names.delete(UNTAGGED);
  const sorted = [...names.values()].sort(collator(locale));
  return untagged ? [...sorted, UNTAGGED] : sorted;
}

export const isChecked = (checked: readonly string[], tag: string): boolean =>
  checked.some((other) => sameTag(other) === sameTag(tag));

export const toggleTag = (checked: readonly string[], tag: string): string[] =>
  isChecked(checked, tag)
    ? checked.filter((other) => sameTag(other) !== sameTag(tag))
    : [...checked, tag];

/**
 * The tables carrying one of the checked tags. A checked tag that no table carries any more has
 * no box to uncheck, so it is ignored.
 */
export function filterByTags(
  tables: readonly StoredTable[],
  checked: readonly string[]
): readonly StoredTable[] {
  const inUse = new Set(tables.flatMap(tagsOf).map(sameTag));
  const wanted = new Set(checked.map(sameTag).filter((tag) => inUse.has(tag)));
  if (wanted.size === 0) return tables;
  return tables.filter((stored) => tagsOf(stored).some((tag) => wanted.has(sameTag(tag))));
}

/** Every word of the query is found in the name, the folder, a tag or an entry. */
function matches({ table, folder, tags }: StoredTable, words: readonly string[]): boolean {
  if (words.length === 0) return true;
  const searched = fold(
    [table.name, folder, ...tags, ...table.entries.map((entry) => entry.text)].join('\n')
  );
  return words.every((word) => searched.includes(word));
}

/** Folders by name, then the tables outside any folder; empty groups are left out. */
export function groupTables(
  tables: readonly StoredTable[],
  { query, favoritesOnly, tags }: Filter,
  locale: string
): FolderGroup[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const shown = sortTables(
    filterByTags(tables, tags).filter(
      (stored) => (!favoritesOnly || stored.favorite) && matches(stored, words)
    ),
    locale
  );
  return [...folderNames(shown, locale), ''].flatMap((folder) => {
    const inside = shown.filter((stored) => stored.folder === folder);
    return inside.length > 0 ? [{ folder, tables: inside }] : [];
  });
}
