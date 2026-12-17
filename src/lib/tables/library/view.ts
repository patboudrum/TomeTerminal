/** Which tables the list shows, and in what order. Pure, hence testable. */
import { fold } from '$lib/commands/search';
import { filterByTags } from '$lib/tags';
import type { StoredTable } from './draft';

export { filterByTags, isChecked, tagNames, toggleTag, UNTAGGED } from '$lib/tags';

export interface Filter {
  readonly query: string;
  readonly favoritesOnly: boolean;
  /** Checked tags; none means no filtering. */
  readonly tags: readonly string[];
}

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
