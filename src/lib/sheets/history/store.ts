/** The copies of the values of the sheets of a campaign database: their rows. */
import type { Database, Row, Statement } from '$lib/storage/database';
import { parseValues } from '../play/values';
import {
  SNAPSHOT_LIMITS,
  SNAPSHOT_ORIGINS,
  type SheetSnapshot,
  type SnapshotOrigin
} from './types';

export function insertSnapshot(snapshot: SheetSnapshot): Statement {
  return {
    sql: `INSERT INTO sheet_snapshots
        (id, sheet_id, template_version, data, label, origin, taken_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
    params: [
      snapshot.id,
      snapshot.sheetId,
      snapshot.templateVersion,
      JSON.stringify(snapshot.values),
      snapshot.label,
      snapshot.origin,
      snapshot.takenAt
    ]
  };
}

/** Keeps the newest automatic copies of a sheet and lets the older ones go; never a manual one. */
export const pruneAutomatic = (sheetId: string): Statement => ({
  sql: `DELETE FROM sheet_snapshots
      WHERE sheet_id = ? AND origin <> 'manual' AND id NOT IN (
        SELECT id FROM sheet_snapshots WHERE sheet_id = ? AND origin <> 'manual'
        ORDER BY taken_at DESC, rowid DESC LIMIT ?)`,
  params: [sheetId, sheetId, SNAPSHOT_LIMITS.automatic]
});

export const removeSnapshot = (id: string): Statement => ({
  sql: 'DELETE FROM sheet_snapshots WHERE id = ?',
  params: [id]
});

export const removeSnapshotsOf = (sheetId: string): Statement => ({
  sql: 'DELETE FROM sheet_snapshots WHERE sheet_id = ?',
  params: [sheetId]
});

/** A database may come from elsewhere: values that cannot be read leave an empty copy, not none. */
function readValues(stored: unknown) {
  try {
    return parseValues(JSON.parse(String(stored)));
  } catch {
    return {};
  }
}

const originOf = (stored: unknown): SnapshotOrigin =>
  SNAPSHOT_ORIGINS.find((origin) => origin === stored) ?? 'manual';

const toSnapshot = (row: Row): SheetSnapshot => ({
  id: String(row.id),
  sheetId: String(row.sheet_id),
  templateVersion: Number(row.template_version),
  values: readValues(row.data),
  label: String(row.label),
  origin: originOf(row.origin),
  takenAt: String(row.taken_at)
});

/** The newest first. */
export async function listSnapshots(db: Database, sheetId: string): Promise<SheetSnapshot[]> {
  return (
    await db.query(
      'SELECT * FROM sheet_snapshots WHERE sheet_id = ? ORDER BY taken_at DESC, rowid DESC',
      [sheetId]
    )
  ).map(toSnapshot);
}

export async function findSnapshot(db: Database, id: string): Promise<SheetSnapshot | undefined> {
  const [row] = await db.query('SELECT * FROM sheet_snapshots WHERE id = ?', [id]);
  return row && toSnapshot(row);
}

/** How many copies the player took of a sheet. */
export async function countManual(db: Database, sheetId: string): Promise<number> {
  const [row] = await db.query(
    "SELECT COUNT(*) AS n FROM sheet_snapshots WHERE sheet_id = ? AND origin = 'manual'",
    [sheetId]
  );
  return Number(row!.n);
}

/** For the trash: a sheet that leaves the campaign takes its copies, and brings them back. */
export function snapshotsFromPayload(payload: unknown): SheetSnapshot[] {
  if (!Array.isArray(payload)) return [];
  const snapshots: SheetSnapshot[] = [];
  for (const item of payload as Partial<Record<keyof SheetSnapshot, unknown>>[]) {
    if (
      item &&
      typeof item.id === 'string' &&
      typeof item.sheetId === 'string' &&
      typeof item.label === 'string' &&
      typeof item.takenAt === 'string' &&
      Number.isInteger(item.templateVersion)
    ) {
      snapshots.push({
        id: item.id,
        sheetId: item.sheetId,
        templateVersion: item.templateVersion as number,
        values: parseValues(item.values),
        label: item.label,
        origin: originOf(item.origin),
        takenAt: item.takenAt
      });
    }
  }
  return snapshots;
}
