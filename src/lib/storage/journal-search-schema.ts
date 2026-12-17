/**
 * The full-text index of the journal (ADR-042). Derived from the `journal` table and kept up to
 * date by triggers. It never leaves the data folder: copies and archives are made without it, as
 * an import refuses triggers and virtual tables, and it is built again when the campaign opens.
 */
import type { Database, Statement } from './database';

const INDEXED = 'title, body, tags';
const ADD = `INSERT INTO journal_search (rowid, ${INDEXED})
  VALUES (new.rowid, new.title, new.body, new.tags);`;
const REMOVE = `INSERT INTO journal_search (journal_search, rowid, ${INDEXED})
  VALUES ('delete', old.rowid, old.title, old.body, old.tags);`;

/** Also migration 10: a change to any of this takes a new migration. */
export const SEARCH_STATEMENTS: readonly string[] = [
  `CREATE VIRTUAL TABLE journal_search USING fts5(
    ${INDEXED},
    content = 'journal',
    tokenize = 'unicode61 remove_diacritics 2'
  )`,
  `CREATE TRIGGER journal_search_insert AFTER INSERT ON journal BEGIN
    ${ADD}
  END`,
  `CREATE TRIGGER journal_search_delete AFTER DELETE ON journal BEGIN
    ${REMOVE}
  END`,
  `CREATE TRIGGER journal_search_update AFTER UPDATE OF ${INDEXED} ON journal BEGIN
    ${REMOVE}
    ${ADD}
  END`,
  "INSERT INTO journal_search (journal_search) VALUES ('rebuild')"
];

/** For a copy, before it is compacted: compacting may renumber the rows the index points to. */
export const DROP_SEARCH: readonly Statement[] = [
  { sql: 'DROP TRIGGER IF EXISTS journal_search_insert' },
  { sql: 'DROP TRIGGER IF EXISTS journal_search_delete' },
  { sql: 'DROP TRIGGER IF EXISTS journal_search_update' },
  { sql: 'DROP TABLE IF EXISTS journal_search' }
];

/** Builds the index of a database that came without it. */
export async function ensureSearchIndex(db: Database): Promise<void> {
  const found = await db.query("SELECT 1 FROM sqlite_master WHERE name = 'journal_search'");
  if (found.length === 0) await db.batch(SEARCH_STATEMENTS.map((sql) => ({ sql })));
}
