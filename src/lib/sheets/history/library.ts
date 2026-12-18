/**
 * The history of the values of a sheet, with the database of the campaign (ADR-052). A copy is
 * taken in the same write as the change it guards, so that no change is made without it.
 */
import type { Database, Statement } from '$lib/storage/database';
import { findSheet } from '../play/store';
import type { CharacterSheet, SheetValues } from '../play/types';
import {
  countManual,
  findSnapshot,
  insertSnapshot,
  listSnapshots,
  pruneAutomatic,
  removeSnapshot
} from './store';
import { SNAPSHOT_LIMITS, type SheetSnapshot, type SnapshotOrigin } from './types';

export interface HistoryDeps {
  database(campaignId: string): Promise<Database>;
  readonly now?: () => Date;
  readonly newId?: () => string;
}

export const cleanLabel = (label: string): string => label.trim().slice(0, SNAPSHOT_LIMITS.label);

/** What the application writes to keep a copy of a sheet as it is: the copy, and the room for it. */
export const keepCopy = (
  sheet: CharacterSheet,
  origin: Exclude<SnapshotOrigin, 'manual'>,
  id: string,
  takenAt: string
): Statement[] => [
  insertSnapshot({
    id,
    sheetId: sheet.id,
    templateVersion: sheet.templateVersion,
    values: sheet.values,
    label: '',
    origin,
    takenAt
  }),
  pruneAutomatic(sheet.id)
];

export function createHistoryLibrary(deps: HistoryDeps) {
  const { database } = deps;
  const now = () => (deps.now ?? (() => new Date()))().toISOString();
  const newId = deps.newId ?? (() => crypto.randomUUID());

  return {
    list: async (campaignId: string, sheetId: string): Promise<SheetSnapshot[]> =>
      listSnapshots(await database(campaignId), sheetId),

    /** A copy of what the sheet holds now, named by the player. Rejects when the history is full. */
    async take(campaignId: string, sheetId: string, label: string): Promise<SheetSnapshot> {
      const db = await database(campaignId);
      const sheet = await findSheet(db, sheetId);
      if (!sheet) throw new Error('This sheet is gone');
      if ((await countManual(db, sheetId)) >= SNAPSHOT_LIMITS.manual) {
        throw new Error('The history of this sheet is full');
      }
      const snapshot: SheetSnapshot = {
        id: newId(),
        sheetId,
        templateVersion: sheet.templateVersion,
        values: sheet.values,
        label: cleanLabel(label),
        origin: 'manual',
        takenAt: now()
      };
      await db.batch([insertSnapshot(snapshot)]);
      return snapshot;
    },

    async find(campaignId: string, id: string): Promise<SheetSnapshot | undefined> {
      return findSnapshot(await database(campaignId), id);
    },

    async remove(campaignId: string, id: string): Promise<void> {
      await (await database(campaignId)).batch([removeSnapshot(id)]);
    },

    /**
     * Puts values on a sheet, after a copy of what it holds: nothing is lost by going back.
     * Rejects when the sheet is gone or is no longer on `version`.
     */
    async restore(
      campaignId: string,
      sheetId: string,
      version: number,
      values: SheetValues
    ): Promise<void> {
      const db = await database(campaignId);
      const sheet = await findSheet(db, sheetId);
      if (!sheet) throw new Error('This sheet is gone');
      if (sheet.templateVersion !== version)
        throw new Error('This sheet is no longer on that version');
      const stamp = now();
      await db.batch([
        ...keepCopy(sheet, 'restore', newId(), stamp),
        {
          sql: 'UPDATE sheets SET data = ?, updated_at = ? WHERE id = ?',
          params: [JSON.stringify(values), stamp, sheetId]
        }
      ]);
    }
  };
}

export type HistoryLibrary = ReturnType<typeof createHistoryLibrary>;
