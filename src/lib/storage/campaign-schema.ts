import type { Migration } from './migrations';

/** Schema of a campaign database. Modules add their tables as new migrations (stage 5 onwards). */
export const CAMPAIGN_MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    statements: ['CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT']
  },
  {
    version: 2,
    statements: [
      `CREATE TABLE scenarios (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        summary TEXT NOT NULL,
        position INTEGER NOT NULL,
        created_at TEXT NOT NULL
      ) STRICT`,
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
