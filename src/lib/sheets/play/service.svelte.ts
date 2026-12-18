/**
 * The sheets of the campaign being played, as the screen uses them. Only the main window reads
 * and writes: the module is not detached (ADR-045).
 */
import { campaignStore } from '$lib/campaigns/tauri';
import { toTrash } from '$lib/campaigns/service.svelte';
import { isTauri } from '$lib/app-info';
import { record } from '$lib/history/undo.svelte';
import { afterTrashRefresh, discard, recover } from '$lib/trash/service.svelte';
import { lockTemplateVersion } from '../template/service.svelte';
import { createSheetLibrary } from './library';
import { SHEET_KIND } from './store';
import type { CharacterSheet, SheetValues } from './types';

const library = createSheetLibrary({
  database: (campaignId) => campaignStore.open(campaignId),
  lock: lockTemplateVersion
});

/** `null` until read, or when the campaign cannot be opened. */
let shown = $state.raw<{ campaignId: string; sheets: readonly CharacterSheet[] } | null>(null);
let failed = $state(false);

/** The sheets last read, and of which campaign. */
export const getSheets = () => shown;

/** True when the last change did not go through. */
export const sheetsFailed = () => failed;

export async function refreshSheets(campaignId: string | undefined): Promise<void> {
  if (!isTauri() || !campaignId) {
    shown = null;
    return;
  }
  try {
    shown = { campaignId, sheets: await library.list(campaignId) };
  } catch (error) {
    console.error(error);
    shown = null;
  }
}

/** Runs a change and reads the sheets again; says whether it went through. */
async function attempt<T>(campaignId: string, operation: () => Promise<T>): Promise<T | undefined> {
  let result: T | undefined;
  try {
    result = await operation();
    failed = false;
  } catch (error) {
    console.error(error);
    failed = true;
  }
  await refreshSheets(campaignId);
  return failed ? undefined : result;
}

const deletionOf = (campaignId: string, sheet: CharacterSheet) => ({
  kind: SHEET_KIND,
  label: sheet.name,
  payload: sheet,
  campaign: campaignId
});

/** An empty sheet on a version of a template; `undefined` when it was not made. Undoable. */
export function createSheet(
  campaignId: string,
  name: string,
  on: { readonly templateId: string; readonly version: number }
): Promise<CharacterSheet | undefined> {
  return attempt(campaignId, async () => {
    const sheet = await library.create(campaignId, name, on);
    // Undoing puts it in the trash, where what was typed into it can still be found.
    let trashed: string | undefined;
    record({
      description: { key: 'history.sheetAdd', values: { name: sheet.name } },
      subject: sheet.id,
      scope: campaignId,
      undo: async () => {
        const current = await library.find(campaignId, sheet.id);
        if (current) trashed = await discard(deletionOf(campaignId, current), trashed);
      },
      redo: async () => {
        if (trashed && !(await library.find(campaignId, sheet.id))) {
          await recover(trashed, campaignId);
        }
      }
    });
    return sheet;
  });
}

export const readSheet = (campaignId: string, id: string) => library.find(campaignId, id);

/** Rejects when the values were not written; the screen shows it and keeps them. */
export const saveSheetValues = (campaignId: string, id: string, values: SheetValues) =>
  library.saveValues(campaignId, id, values);

export async function renameSheet(campaignId: string, id: string, name: string): Promise<boolean> {
  const done = await attempt(campaignId, async () => {
    const before = await library.find(campaignId, id);
    if (!before) throw new Error('The sheet no longer exists');
    await library.rename(campaignId, id, name);
    const after = (await library.find(campaignId, id))?.name ?? name;
    record({
      description: { key: 'history.sheetRename', values: { name: after } },
      subject: id,
      scope: campaignId,
      undo: () => library.rename(campaignId, id, before.name).then(() => refreshSheets(campaignId)),
      redo: () => library.rename(campaignId, id, after).then(() => refreshSheets(campaignId))
    });
    return true;
  });
  return done === true;
}

/** To the trash of the campaign, hence undoable. */
export async function deleteSheet(campaignId: string, id: string): Promise<boolean> {
  const done = await attempt(campaignId, async () => {
    const sheet = await library.find(campaignId, id);
    if (!sheet) return true;
    await toTrash(deletionOf(campaignId, sheet));
    return true;
  });
  return done === true;
}

// Deleting, undoing and restoring all go through the trash; so does a change of data folder.
afterTrashRefresh(() => refreshSheets(shown?.campaignId));
