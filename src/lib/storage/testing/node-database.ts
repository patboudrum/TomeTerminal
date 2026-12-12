/** Test double of `Database` on the SQLite bundled with Node, so that the SQL really runs. */
import { DatabaseSync } from 'node:sqlite';
import type { Database, Row, SqlValue } from '../database';

const bind = (params: readonly SqlValue[]) =>
  params.map((value) => (typeof value === 'boolean' ? Number(value) : value));

export function nodeDatabase(): Database & { readonly backups: number[] } {
  const sqlite = new DatabaseSync(':memory:');
  const backups: number[] = [];
  return {
    backups,
    query: async (sql, params = []) =>
      sqlite
        .prepare(sql)
        .all(...bind(params))
        .map((row) => ({ ...row }) as Row),
    batch: async (statements) => {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        for (const { sql, params = [] } of statements) sqlite.prepare(sql).run(...bind(params));
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
    backup: async (version) => void backups.push(version)
  };
}
