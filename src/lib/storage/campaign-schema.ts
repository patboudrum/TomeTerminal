import type { Migration } from './migrations';

/** Schema of a campaign database. Modules add their tables as new migrations (stage 5 onwards). */
export const CAMPAIGN_MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    statements: ['CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT']
  }
];
