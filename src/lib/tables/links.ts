/** How tables refer to one another. */
import type { Table, TableLink } from './types';

/** True for an entry that draws again from its own table. */
export const rerolls = (entry: { readonly links?: readonly TableLink[] }, id: string): boolean =>
  entry.links?.some((link) => link.table === id) ?? false;

/** Ids of the other tables this one links to, each once. */
function linked({ id, entries }: Table): string[] {
  const ids = entries.flatMap((entry) => entry.links?.map((link) => link.table) ?? []);
  return [...new Set(ids)].filter((other) => other !== id);
}

/**
 * Names of the tables of a loop that `table` would close among `others`, from itself back to
 * itself; `null` when there is none. A table rerolling on itself is not a loop.
 */
export function findLoop(table: Table, others: readonly Table[]): string[] | null {
  const byId = new Map(others.map((other) => [other.id, other]));
  const seen = new Set<string>();

  const search = (from: Table): string[] | null => {
    for (const id of linked(from)) {
      if (id === table.id) return [from.name, table.name];
      const next = byId.get(id);
      if (!next || seen.has(id)) continue;
      seen.add(id);
      const path = search(next);
      if (path) return [from.name, ...path];
    }
    return null;
  };
  return search(table);
}
