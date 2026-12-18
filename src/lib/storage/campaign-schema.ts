import type { Database } from './database';
import { ensureSearchIndex, SEARCH_STATEMENTS } from './journal-search-schema';
import { migrate, type Migration } from './migrations';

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
  },
  {
    version: 3,
    // Nothing cascades: an item is only removed once what it holds is (ADR-032).
    statements: [
      `CREATE TABLE sessions (
        id TEXT PRIMARY KEY,
        scenario_id TEXT NOT NULL REFERENCES scenarios (id),
        name TEXT NOT NULL,
        summary TEXT NOT NULL,
        position INTEGER NOT NULL,
        created_at TEXT NOT NULL
      ) STRICT`,
      `CREATE TABLE scenes (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES sessions (id),
        name TEXT NOT NULL,
        summary TEXT NOT NULL,
        position INTEGER NOT NULL,
        created_at TEXT NOT NULL
      ) STRICT`
    ]
  },
  {
    version: 4,
    statements: [
      `CREATE TABLE elements (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        active INTEGER NOT NULL,
        player INTEGER NOT NULL,
        created_at TEXT NOT NULL
      ) STRICT`
    ]
  },
  {
    version: 5,
    // Clocks and gauges (ADR-034); the other elements keep 0.
    statements: [
      'ALTER TABLE elements ADD COLUMN value INTEGER NOT NULL DEFAULT 0',
      'ALTER TABLE elements ADD COLUMN size INTEGER NOT NULL DEFAULT 0'
    ]
  },
  {
    version: 6,
    // Pictures and maps (ADR-035): `file` names a file of the media folder of the campaign.
    statements: [
      `CREATE TABLE media (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        file TEXT NOT NULL,
        created_at TEXT NOT NULL
      ) STRICT`
    ]
  },
  {
    version: 7,
    // The journal (ADR-038); what an entry belongs to comes with a later migration.
    statements: [
      `CREATE TABLE journal (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      ) STRICT`
    ]
  },
  {
    version: 8,
    // What a journal entry belongs to and its tags (ADR-039). No foreign key: an entry outlives
    // the scenario, session or scene it names.
    statements: [
      "ALTER TABLE journal ADD COLUMN story_id TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE journal ADD COLUMN tags TEXT NOT NULL DEFAULT '[]'"
    ]
  },
  {
    version: 9,
    // What an element was called before, so that links written then still lead to it (ADR-040).
    statements: ["ALTER TABLE elements ADD COLUMN former_names TEXT NOT NULL DEFAULT '[]'"]
  },
  {
    version: 10,
    // The full-text index of the journal (ADR-042).
    statements: SEARCH_STATEMENTS
  },
  {
    version: 11,
    // Character sheets (ADR-048): the values typed on a version of a template of the library,
    // as JSON under the id of each variable. No foreign key: the template is in another database.
    statements: [
      `CREATE TABLE sheets (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        template_id TEXT NOT NULL,
        template_version INTEGER NOT NULL,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      ) STRICT`
    ]
  },
  {
    version: 12,
    // The earlier values of a sheet (ADR-052): a copy of what it held on a version of its template.
    // No foreign key, like `sheets`: a sheet in the trash takes its history with it.
    statements: [
      `CREATE TABLE sheet_snapshots (
        id TEXT PRIMARY KEY,
        sheet_id TEXT NOT NULL,
        template_version INTEGER NOT NULL,
        data TEXT NOT NULL,
        label TEXT NOT NULL,
        origin TEXT NOT NULL,
        taken_at TEXT NOT NULL
      ) STRICT`,
      'CREATE INDEX sheet_snapshots_sheet ON sheet_snapshots (sheet_id, taken_at)'
    ]
  }
];

/** Brings the database of a campaign to what the application expects of it. */
export async function prepareCampaignDatabase(db: Database): Promise<void> {
  await migrate(db, CAMPAIGN_MIGRATIONS);
  await ensureSearchIndex(db);
}
