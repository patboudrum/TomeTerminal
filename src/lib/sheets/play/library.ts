/**
 * What the sheets of a campaign do with its database and with the library of templates, in the
 * order that keeps them agreeing: the version a sheet is made on is locked before the sheet
 * exists, so that a sheet never stands on a version that can still change. The ends are given.
 */
import type { Database } from '$lib/storage/database';
import { keepCopy } from '../history/library';
import { findSheet, insertSheet, listSheets, moveSheet, renameSheet, updateValues } from './store';
import { SHEET_LIMITS, type CharacterSheet, type SheetValues } from './types';

export interface SheetLibraryDeps {
  database(campaignId: string): Promise<Database>;
  /** Marks a version of a template as used by a sheet. */
  lock(templateId: string, version: number): Promise<void>;
  readonly now?: () => Date;
  readonly newId?: () => string;
}

export const cleanSheetName = (name: string): string => name.trim().slice(0, SHEET_LIMITS.name);

export function createSheetLibrary(deps: SheetLibraryDeps) {
  const { database, lock } = deps;
  const now = () => (deps.now ?? (() => new Date()))().toISOString();
  const newId = deps.newId ?? (() => crypto.randomUUID());

  return {
    async list(campaignId: string): Promise<CharacterSheet[]> {
      return listSheets(await database(campaignId));
    },

    async find(campaignId: string, id: string): Promise<CharacterSheet | undefined> {
      return findSheet(await database(campaignId), id);
    },

    /** An empty sheet on a version of a template. Rejects when it was not made. */
    async create(
      campaignId: string,
      name: string,
      on: { readonly templateId: string; readonly version: number }
    ): Promise<CharacterSheet> {
      const clean = cleanSheetName(name);
      if (!clean) throw new Error('A sheet needs a name');
      const stamp = now();
      const sheet: CharacterSheet = {
        id: newId(),
        name: clean,
        templateId: on.templateId,
        templateVersion: on.version,
        values: {},
        createdAt: stamp,
        updatedAt: stamp
      };
      const db = await database(campaignId);
      await lock(on.templateId, on.version);
      await db.batch([insertSheet(sheet)]);
      return sheet;
    },

    /** Rejects when the sheet is gone: what was typed must not be taken as saved. */
    async saveValues(campaignId: string, id: string, values: SheetValues): Promise<void> {
      await updateValues(await database(campaignId), id, values, now());
    },

    /**
     * Puts a sheet on another version of its template, with the values it holds there (7.8). The
     * new version is locked before the sheet stands on it. Rejects when the sheet is gone or is
     * no longer on `from` (it changed since the move was worked out); then nothing is written.
     */
    async move(
      campaignId: string,
      id: string,
      from: number,
      to: { readonly version: number; readonly values: SheetValues },
      /** Keep a copy of the sheet as it is, in the same step: the application moves it by itself. */
      keep?: 'upgrade'
    ): Promise<void> {
      const db = await database(campaignId);
      const sheet = await findSheet(db, id);
      if (!sheet) throw new Error('This sheet is gone');
      await lock(sheet.templateId, to.version);
      const stamp = now();
      await moveSheet(db, id, from, to, stamp, keep ? keepCopy(sheet, keep, newId(), stamp) : []);
    },

    async rename(campaignId: string, id: string, name: string): Promise<void> {
      const clean = cleanSheetName(name);
      if (!clean) throw new Error('A sheet needs a name');
      await renameSheet(await database(campaignId), id, clean, now());
    }
  };
}

export type SheetLibrary = ReturnType<typeof createSheetLibrary>;
