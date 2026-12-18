/**
 * The history of a sheet as the screen uses it. Only the main window reads and writes (ADR-045).
 * The copies of the application itself are taken by the library, in the write they guard.
 */
import { campaignStore } from '$lib/campaigns/tauri';
import { refreshSheets, readSheet } from '../play/service.svelte';
import { planUpgrade } from '../upgrade/plan';
import type { StoredTemplate } from '../template/types';
import { createHistoryLibrary } from './library';
import type { SheetSnapshot } from './types';

const library = createHistoryLibrary({ database: (campaignId) => campaignStore.open(campaignId) });

/** `undefined` when the history cannot be read. */
export async function listHistory(
  campaignId: string,
  sheetId: string
): Promise<SheetSnapshot[] | undefined> {
  try {
    return await library.list(campaignId, sheetId);
  } catch (error) {
    console.error(error);
    return undefined;
  }
}

/** A named copy of the sheet as it is in the base; `undefined` when it was not kept. */
export async function takeSnapshot(
  campaignId: string,
  sheetId: string,
  label: string
): Promise<SheetSnapshot | undefined> {
  try {
    return await library.take(campaignId, sheetId, label);
  } catch (error) {
    console.error(error);
    return undefined;
  }
}

export async function deleteSnapshot(campaignId: string, id: string): Promise<boolean> {
  try {
    await library.remove(campaignId, id);
    return true;
  } catch (error) {
    console.error(error);
    return false;
  }
}

/**
 * Puts the values of a copy back on the sheet, after a copy of what it holds now. A copy made on
 * another version of the template is carried to the version the sheet is on, as an update would
 * (ADR-051). Says how many values did not make it, or `undefined` when nothing was changed.
 */
export async function restoreSnapshot(
  campaignId: string,
  sheetId: string,
  template: StoredTemplate,
  snapshotId: string
): Promise<{ lost: number } | undefined> {
  try {
    const [sheet, snapshot] = await Promise.all([
      readSheet(campaignId, sheetId),
      library.find(campaignId, snapshotId)
    ]);
    const now = sheet && template.versions.find((item) => item.number === sheet.templateVersion);
    const then =
      snapshot && template.versions.find((item) => item.number === snapshot.templateVersion);
    if (!sheet || !snapshot || snapshot.sheetId !== sheet.id || !now || !then) {
      throw new Error('The copy cannot be put back on this sheet');
    }
    const plan = planUpgrade(snapshot.values, then, now);
    await library.restore(campaignId, sheet.id, sheet.templateVersion, plan.values);
    await refreshSheets(campaignId);
    return {
      lost: plan.dropped.length + plan.removed.filter((item) => item.value !== undefined).length
    };
  } catch (error) {
    console.error(error);
    return undefined;
  }
}
