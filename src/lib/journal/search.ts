/** Searching the journal of a campaign with its full-text index. */
import type { Database } from '$lib/storage/database';

/**
 * What the player typed, as an FTS5 query: every word must be there, as the start of a word.
 * Each is quoted, so that nothing typed is read as an operator. `''` when there is no word.
 */
export function matchExpression(query: string): string {
  return query
    .split(/[\s\p{Cc}]+/u)
    .filter((word) => /[\p{L}\p{N}]/u.test(word))
    .map((word) => `"${word.replaceAll('"', '""')}"*`)
    .join(' ');
}

/** Around the words found, in an excerpt. */
const START = '\u0002';
const END = '\u0003';

/** The entries that match, each with an excerpt of its text. */
export async function searchEntries(
  db: Database,
  query: string
): Promise<ReadonlyMap<string, string>> {
  const expression = matchExpression(query);
  if (!expression) return new Map();
  const rows = await db.query(
    `SELECT journal.id AS id,
        snippet(journal_search, 1, char(2), char(3), '…', 12) AS excerpt
      FROM journal_search JOIN journal ON journal.rowid = journal_search.rowid
      WHERE journal_search MATCH ?`,
    [expression]
  );
  return new Map(rows.map((row) => [String(row.id), String(row.excerpt)]));
}

export interface Part {
  readonly text: string;
  /** A word that was searched for. */
  readonly hit: boolean;
}

/** An excerpt cut at the words found; none when the text holds none, only the title or a tag. */
export function excerptParts(excerpt: string): readonly Part[] {
  if (!excerpt.includes(START)) return [];
  const [before = '', ...found] = excerpt.replace(/\s+/g, ' ').split(START);
  return [
    { text: before, hit: false },
    ...found.flatMap((piece) => {
      const [hit = '', ...after] = piece.split(END);
      return [
        { text: hit, hit: true },
        { text: after.join(''), hit: false }
      ];
    })
  ].filter((part) => part.text !== '');
}
