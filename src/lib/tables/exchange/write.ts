/** What goes into an exported file. */
import type { StoredTable } from '../library/draft';
import { tableToCsv } from './csv';
import { writeJson } from './json';
import { tableToMarkdown } from './markdown';
import type { Headers } from './rows';
import type { Format } from './types';

/** The tables asked for, followed by those they link to, at any depth. */
export function withLinked(
  asked: readonly StoredTable[],
  library: readonly StoredTable[]
): StoredTable[] {
  const byId = new Map(library.map((stored) => [stored.table.id, stored]));
  const found = new Map(asked.map((stored) => [stored.table.id, stored]));
  // A map also visits what is added while it is walked.
  for (const { table } of found.values()) {
    for (const link of table.entries.flatMap((entry) => entry.links ?? [])) {
      const linked = byId.get(link.table);
      if (linked && !found.has(link.table)) found.set(link.table, linked);
    }
  }
  return [...found.values()];
}

/** A name the three systems accept. */
export function fileName(name: string, format: Format): string {
  const safe = name
    .replace(/[<>:"/\\|?*\p{Cc}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
    .replace(/^\.+|[. ]+$/g, '');
  return `${safe || 'tables'}.${format}`;
}

export interface ExportOptions {
  readonly format: Format;
  readonly tables: readonly StoredTable[];
  readonly locale: string;
  readonly headers: Headers;
}

/** The contents of the file; CSV holds the first table only. */
export function writeTables({ format, tables, locale, headers }: ExportOptions): string {
  const names = new Map(tables.map(({ table }) => [table.id, table.name]));
  const nameOf = (id: string) => names.get(id);
  if (format === 'json') return writeJson(tables, locale);
  if (format === 'csv') return tableToCsv(tables[0]!.table, headers, nameOf);
  return tables.map(({ table }) => tableToMarkdown(table, headers, nameOf)).join('\n');
}
