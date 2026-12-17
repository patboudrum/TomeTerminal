/** Archiving, duplicating, exporting and importing campaigns, as the interface asks. */
import { SchemaTooNewError } from '$lib/storage/migrations';
import { tauriArchive, tauriCampaignFolders, type FileFilter } from '$lib/storage/tauri';
import { getChoices } from '$lib/settings/preferences.svelte';
import { callMain, isDetached, tellMain } from '$lib/windows/client';
import { archiveFileName, duplicatePlan, exportPlan, timestamp, type CopyMode } from './archive';
import {
  ask,
  changeCampaigns,
  recordCreation,
  refreshCampaigns,
  setCurrentCampaign
} from './service.svelte';
import { campaignStore as store } from './tauri';
import type { Campaign } from './types';

export interface Duplication {
  readonly id: string;
  /** Identifier of the copy, chosen by the window that asks, to show it afterwards. */
  readonly copyId: string;
  readonly name: string;
  readonly mode: CopyMode;
}

/** An archived campaign is put away, not played. The opposite button undoes it. */
export function setArchived(id: string, archived: boolean): Promise<void> {
  if (isDetached()) return tellMain('campaigns.archive', { id, archived });
  return changeCampaigns(() => store.setArchived(id, archived)).then(async (done) => {
    if (done && archived && getChoices().campaignId === id) await setCurrentCampaign(undefined);
  });
}

/** Undoable: undoing puts the copy in the trash. */
export function duplicateCampaign(duplication: Duplication): Promise<boolean> {
  if (isDetached()) return ask(callMain('campaigns.copy', duplication));
  const { id, copyId, name, mode } = duplication;
  return changeCampaigns(async () => {
    const source = await store.find(id);
    if (!source) throw new Error('This campaign is gone');
    const copy = { ...source, id: copyId, name, createdAt: timestamp() };
    await tauriArchive.duplicate(id, copyId, duplicatePlan(copy, mode));
    recordCreation(copy, 'history.campaignCopy');
  });
}

/**
 * Writes a campaign to the zip the player chooses; `null` when they give up, else how many
 * media files were not found. Only reads, so any window does it itself.
 */
export function exportCampaign(
  { id, name }: Pick<Campaign, 'id' | 'name'>,
  title: string,
  filters: readonly FileFilter[]
): Promise<number | null> {
  return tauriArchive.export(id, exportPlan(), {
    name,
    exportedAt: timestamp(),
    title,
    fileName: archiveFileName(name),
    filters
  });
}

/**
 * Makes a campaign from an archive the player picks, in a dialog of this window. Returns its
 * identifier, or `null` when they give up; throws with the reason of a refusal.
 */
export async function importCampaign(
  title: string,
  filters: readonly FileFilter[]
): Promise<string | null> {
  const id = crypto.randomUUID();
  if (!(await tauriArchive.import(title, filters, id))) return null;
  await adoptCampaign(id);
  return id;
}

/** Takes in a folder unpacked from an archive, or erases it. Undoable. */
export async function adoptCampaign(id: string): Promise<void> {
  if (isDetached()) return callMain('campaigns.adopt', id);
  let campaign: Campaign;
  try {
    campaign = await store.adopt(id);
  } catch (error) {
    await tauriCampaignFolders.remove(id);
    await refreshCampaigns();
    const reason = error instanceof SchemaTooNewError ? 'tooNew' : 'notArchive';
    throw new Error(reason, { cause: error });
  }
  await refreshCampaigns();
  recordCreation(campaign, 'history.campaignImport');
}
