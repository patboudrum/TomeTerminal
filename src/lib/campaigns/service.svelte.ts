/** The campaigns as the interface uses them. The main window reads and writes; others mirror. */
import { isTauri } from '$lib/app-info';
import { record } from '$lib/history/undo.svelte';
import { choose, getChoices } from '$lib/settings/preferences.svelte';
import {
  afterTrashRefresh,
  deleteToTrash,
  discard,
  hasFailed as trashFailed,
  recover
} from '$lib/trash/service.svelte';
import { callMain, isDetached, tellMain } from '$lib/windows/client';
import { toCampaign, toScenario, type CampaignDraft, type ScenarioDraft } from './draft';
import { campaignStore as store } from './tauri';
import { CAMPAIGN_KIND, SCENARIO_KIND } from './trash-kinds';
import type { LoadedCampaign } from './types';

/** `null` until loaded, or when the library cannot be opened. */
let campaigns = $state.raw<readonly LoadedCampaign[] | null>(null);
let unreadable = $state(0);
let failed = $state(false);

export function getCampaigns(): readonly LoadedCampaign[] | null {
  return campaigns;
}

export function getUnreadableCampaigns(): number {
  return unreadable;
}

/** True when the last change did not go through. */
export function campaignsFailed(): boolean {
  return failed;
}

/** The campaign being played, if it is still there. */
export function getCurrentCampaign(): LoadedCampaign | undefined {
  const id = getChoices().campaignId;
  return campaigns?.find((campaign) => campaign.id === id);
}

export function setCurrentCampaign(id: string | undefined): Promise<void> {
  return choose({ campaignId: id });
}

export async function refreshCampaigns(): Promise<void> {
  if (!isTauri() || isDetached()) return;
  try {
    const list = await store.list();
    campaigns = list.campaigns;
    unreadable = list.unreadable;
  } catch (error) {
    console.error(error);
    campaigns = null;
    unreadable = 0;
  }
}

async function attempt(operation: () => Promise<void>): Promise<boolean> {
  try {
    await operation();
    failed = false;
  } catch (error) {
    console.error(error);
    failed = true;
  }
  await refreshCampaigns();
  return !failed;
}

/** Sends to the main window; false when it could not do it. */
const ask = (request: Promise<void>): Promise<boolean> =>
  request.then(
    () => true,
    (error: unknown) => {
      console.error(error);
      return false;
    }
  );

async function toTrash(deletion: Parameters<typeof deleteToTrash>[0]): Promise<void> {
  await deleteToTrash(deletion);
  // The trash keeps its own failures to itself.
  if (trashFailed()) throw new Error('Not deleted');
}

/** Creates or changes a campaign; a new one becomes the campaign being played. Undoable. */
export function saveCampaign(draft: CampaignDraft): Promise<boolean> {
  if (isDetached()) return ask(callMain('campaigns.save', draft));
  return attempt(async () => {
    const before = draft.isNew ? undefined : await store.find(draft.id);
    if (!draft.isNew && !before) throw new Error('This campaign is gone');
    const after = toCampaign(draft, before);
    await store.save(after);
    const subject = after.id;
    const description = {
      key: before ? 'history.campaignEdit' : 'history.campaignAdd',
      values: { name: after.name }
    } as const;
    if (before) {
      record({
        description,
        subject,
        scope: subject,
        undo: () => store.save(before).then(refreshCampaigns),
        redo: () => store.save(after).then(refreshCampaigns)
      });
      return;
    }
    await setCurrentCampaign(after.id);
    // Undoing a creation puts the campaign in the trash, where it can still be found.
    const deletion = deletionOf(after);
    let trashed: string | undefined;
    record({
      description,
      subject,
      scope: subject,
      undo: async () => {
        trashed = await discard(deletion, trashed);
        await refreshCampaigns();
      },
      redo: async () => {
        await recover(trashed!);
        await refreshCampaigns();
      }
    });
  });
}

const deletionOf = ({ id, name }: { id: string; name: string }) => ({
  kind: CAMPAIGN_KIND,
  label: name,
  payload: { id, name }
});

/** To the trash, hence undoable: the folder stays until the deletion is made permanent. */
export function deleteCampaign(id: string): Promise<void> {
  if (isDetached()) return tellMain('campaigns.delete', id);
  return attempt(async () => {
    const campaign = await store.find(id);
    if (campaign) await toTrash(deletionOf(campaign));
  }).then(() => undefined);
}

export function saveScenario(draft: ScenarioDraft): Promise<boolean> {
  if (isDetached()) return ask(callMain('scenarios.save', draft));
  const { campaignId } = draft;
  return attempt(async () => {
    const before = draft.isNew ? undefined : await store.findScenario(campaignId, draft.id);
    if (!draft.isNew && !before) throw new Error('This scenario is gone');
    let after = toScenario(draft, before);
    if (before) await store.updateScenario(campaignId, after);
    else after = await store.addScenario(campaignId, after);
    const write = () =>
      before ? store.updateScenario(campaignId, after) : store.insertScenario(campaignId, after);
    const revert = () =>
      before
        ? store.updateScenario(campaignId, before)
        : store.removeScenario(campaignId, after.id);
    record({
      description: {
        key: before ? 'history.scenarioEdit' : 'history.scenarioAdd',
        values: { name: after.name }
      },
      subject: after.id,
      scope: campaignId,
      undo: () => revert().then(refreshCampaigns),
      redo: () => write().then(refreshCampaigns)
    });
  });
}

/** Not recorded for undo: the opposite button undoes it. */
export function moveScenario(campaignId: string, id: string, step: -1 | 1): Promise<void> {
  if (isDetached()) return tellMain('scenarios.move', { campaignId, id, step });
  return attempt(() => store.moveScenario(campaignId, id, step)).then(() => undefined);
}

/** To the trash of the campaign, hence undoable. */
export function deleteScenario(campaignId: string, id: string): Promise<void> {
  if (isDetached()) return tellMain('scenarios.delete', { campaignId, id });
  return attempt(async () => {
    const scenario = await store.findScenario(campaignId, id);
    if (!scenario) return;
    await toTrash({
      kind: SCENARIO_KIND,
      label: scenario.name,
      payload: scenario,
      campaign: campaignId
    });
  }).then(() => undefined);
}

/** In a detached window: shows what the main one read. */
export function mirrorCampaigns(
  next: readonly LoadedCampaign[] | null,
  nextUnreadable: number,
  nextFailed: boolean
): void {
  campaigns = next;
  unreadable = nextUnreadable;
  failed = nextFailed;
}

// Deleting, undoing and restoring all go through the trash; so does a change of data folder.
afterTrashRefresh(refreshCampaigns);
