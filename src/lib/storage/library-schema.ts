import type { Migration } from './migrations';

/** Schema of the library database: what belongs to the player, not to one campaign. */
export const LIBRARY_MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    statements: [
      `CREATE TABLE trash (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        label TEXT NOT NULL,
        payload TEXT NOT NULL,
        deleted_at TEXT NOT NULL
      ) STRICT`
    ]
  }
];
