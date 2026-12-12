import type { Database } from './database';

export interface Migration {
  /** Consecutive, starting at 1. A released migration is never edited. */
  readonly version: number;
  readonly statements: readonly string[];
}

/** The file was written by a newer version of the application: do not touch it. */
export class SchemaTooNewError extends Error {
  constructor(
    readonly found: number,
    readonly supported: number
  ) {
    super(`Database schema ${found} is newer than the supported schema ${supported}`);
    this.name = 'SchemaTooNewError';
  }
}

/**
 * Brings a database to the latest schema, one transaction per migration. The version is kept in
 * SQLite's `user_version`; an existing database is backed up before being changed.
 */
export async function migrate(db: Database, migrations: readonly Migration[]): Promise<number> {
  const [row] = await db.query('PRAGMA user_version');
  const current = Number(row?.user_version ?? 0);
  const latest = migrations.at(-1)?.version ?? 0;
  if (current > latest) throw new SchemaTooNewError(current, latest);
  if (current > 0 && current < latest) await db.backup(current);

  for (const { version, statements } of migrations) {
    if (version <= current) continue;
    await db.batch([...statements, `PRAGMA user_version = ${version}`].map((sql) => ({ sql })));
  }
  return latest;
}
