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
  },
  {
    version: 2,
    statements: [
      `CREATE TABLE rolls (
        id TEXT PRIMARY KEY,
        rolled_at TEXT NOT NULL,
        input TEXT NOT NULL,
        result TEXT NOT NULL
      ) STRICT`,
      'CREATE INDEX rolls_by_date ON rolls (rolled_at)'
    ]
  },
  {
    version: 3,
    statements: [
      `CREATE TABLE macros (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        notation TEXT NOT NULL,
        favorite INTEGER NOT NULL,
        created_at TEXT NOT NULL
      ) STRICT`
    ]
  },
  {
    version: 4,
    statements: [
      `CREATE TABLE random_tables (
        id TEXT PRIMARY KEY,
        definition TEXT NOT NULL,
        folder TEXT NOT NULL,
        tags TEXT NOT NULL,
        favorite INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      ) STRICT`
    ]
  },
  {
    version: 5,
    statements: [
      `CREATE TABLE oracle_entries (
        id TEXT PRIMARY KEY,
        asked_at TEXT NOT NULL,
        entry TEXT NOT NULL
      ) STRICT`,
      'CREATE INDEX oracle_entries_by_date ON oracle_entries (asked_at)'
    ]
  },
  {
    version: 6,
    statements: [
      `CREATE TABLE scene_items (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        name TEXT NOT NULL,
        active INTEGER NOT NULL,
        created_at TEXT NOT NULL
      ) STRICT`
    ]
  },
  {
    version: 7,
    statements: [
      `CREATE TABLE oracle_packs (
        id TEXT PRIMARY KEY,
        definition TEXT NOT NULL,
        imported_at TEXT NOT NULL
      ) STRICT`
    ]
  },
  {
    version: 8,
    // Campaigns in the trash: their folders stay until the deletion is made permanent.
    statements: ['CREATE TABLE deleted_campaigns (id TEXT PRIMARY KEY) STRICT']
  },
  {
    version: 9,
    // The campaign and scene a roll was made in, as JSON; NULL outside a campaign.
    statements: ['ALTER TABLE rolls ADD COLUMN context TEXT']
  },
  {
    version: 10,
    // Sheet templates (ADR-045): the template, then each of its versions as JSON.
    statements: [
      `CREATE TABLE sheet_templates (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      ) STRICT`,
      `CREATE TABLE sheet_template_versions (
        template_id TEXT NOT NULL REFERENCES sheet_templates (id),
        number INTEGER NOT NULL,
        definition TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (template_id, number)
      ) STRICT`
    ]
  },
  {
    version: 11,
    // The versions a sheet was made from (ADR-048): they are not edited any more. No foreign key:
    // the sheets are in other databases, and the mark outlives the sheet.
    statements: [
      `CREATE TABLE sheet_version_locks (
        template_id TEXT NOT NULL,
        number INTEGER NOT NULL,
        PRIMARY KEY (template_id, number)
      ) STRICT`
    ]
  }
];
