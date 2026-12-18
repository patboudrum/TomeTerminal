/** The character sheets of a campaign database: their rows and their trash. */
import type { Database, Row, Statement } from '$lib/storage/database';
import type { TrashKind } from '$lib/trash/trash';
import { insertSnapshot, removeSnapshotsOf, snapshotsFromPayload } from '../history/store';
import type { SheetSnapshot } from '../history/types';
import { parseValues } from './values';
import type { CharacterSheet } from './types';

export const SHEET_KIND = 'characterSheet';

export function insertSheet(sheet: CharacterSheet): Statement {
  return {
    sql: `INSERT INTO sheets
        (id, name, template_id, template_version, data, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
    params: [
      sheet.id,
      sheet.name,
      sheet.templateId,
      sheet.templateVersion,
      JSON.stringify(sheet.values),
      sheet.createdAt,
      sheet.updatedAt
    ]
  };
}

export const removeSheet = (id: string): Statement => ({
  sql: 'DELETE FROM sheets WHERE id = ?',
  params: [id]
});

/** A database may come from elsewhere: values that cannot be read leave an empty sheet, not none. */
function readValues(stored: unknown) {
  try {
    return parseValues(JSON.parse(String(stored)));
  } catch {
    return {};
  }
}

const toSheet = (row: Row): CharacterSheet => ({
  id: String(row.id),
  name: String(row.name),
  templateId: String(row.template_id),
  templateVersion: Number(row.template_version),
  values: readValues(row.data),
  createdAt: String(row.created_at),
  updatedAt: String(row.updated_at)
});

/** In the order they were made. */
export async function listSheets(db: Database): Promise<CharacterSheet[]> {
  return (await db.query('SELECT * FROM sheets ORDER BY created_at, rowid')).map(toSheet);
}

export async function findSheet(db: Database, id: string): Promise<CharacterSheet | undefined> {
  const [row] = await db.query('SELECT * FROM sheets WHERE id = ?', [id]);
  return row && toSheet(row);
}

/** Fails when the sheet is gone: what was typed must not be taken as saved. */
export async function updateValues(
  db: Database,
  id: string,
  values: CharacterSheet['values'],
  updatedAt: string
): Promise<void> {
  if (!(await findSheet(db, id))) throw new Error('This sheet is gone');
  await db.batch([
    {
      sql: 'UPDATE sheets SET data = ?, updated_at = ? WHERE id = ?',
      params: [JSON.stringify(values), updatedAt, id]
    }
  ]);
}

/** Fails when the sheet is gone or no longer on `from`: nothing is written then. */
export async function moveSheet(
  db: Database,
  id: string,
  from: number,
  to: { readonly version: number; readonly values: CharacterSheet['values'] },
  updatedAt: string,
  /** Written in the same step, before the move: a copy of the sheet as it was, for instance. */
  before: readonly Statement[] = []
): Promise<void> {
  const sheet = await findSheet(db, id);
  if (!sheet) throw new Error('This sheet is gone');
  if (sheet.templateVersion !== from) throw new Error('This sheet is no longer on that version');
  await db.batch([
    ...before,
    {
      sql: 'UPDATE sheets SET template_version = ?, data = ?, updated_at = ? WHERE id = ?',
      params: [to.version, JSON.stringify(to.values), updatedAt, id]
    }
  ]);
}

export async function renameSheet(
  db: Database,
  id: string,
  name: string,
  updatedAt: string
): Promise<void> {
  if (!(await findSheet(db, id))) throw new Error('This sheet is gone');
  await db.batch([
    {
      sql: 'UPDATE sheets SET name = ?, updated_at = ? WHERE id = ?',
      params: [name, updatedAt, id]
    }
  ]);
}

/** What goes to the trash with a sheet: the sheet and its history. */
export type SheetWithHistory = CharacterSheet & { readonly history?: readonly SheetSnapshot[] };

function fromPayload(
  payload: unknown
): CharacterSheet & { readonly history: readonly SheetSnapshot[] } {
  const sheet = payload as Partial<Record<keyof CharacterSheet, unknown>> | null;
  const strings = ['id', 'name', 'templateId', 'createdAt', 'updatedAt'] as const;
  if (
    !strings.every((key) => typeof sheet?.[key] === 'string') ||
    !Number.isInteger(sheet?.templateVersion)
  ) {
    throw new Error('Invalid sheet payload');
  }
  return {
    ...(sheet as unknown as CharacterSheet),
    values: parseValues(sheet?.values),
    history: snapshotsFromPayload((sheet as { history?: unknown }).history)
  };
}

/** In the database of the campaign. */
export const sheetTrashKind: TrashKind = {
  remove: (payload) => {
    const { id } = fromPayload(payload);
    return [removeSheet(id), removeSnapshotsOf(id)];
  },
  restore: (payload) => {
    const { history, ...sheet } = fromPayload(payload);
    return [insertSheet(sheet), ...history.map(insertSnapshot)];
  }
};
