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
import { toCampaign, toStoryItem, type CampaignDraft, type StoryDraft } from './draft';
import { playContext } from './story';
import { campaignStore as store } from './tauri';
import { CAMPAIGN_KIND } from './trash-kinds';
import type { Campaign, Level, LoadedCampaign } from './types';

/** Where an item of a campaign is. */
export interface ItemRef {
  readonly campaignId: string;
  readonly level: Level;
  readonly id: string;
}

/** `null` until loaded, or when the library cannot be opened. */
let campaigns = $state.raw<readonly LoadedCampaign[] | null>(null);
let unreadable = $state(0);
let failed = $state(false);
let loaded = $state(false);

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

/** False until a first read has ended, well or not. */
export function campaignsLoaded(): boolean {
  return loaded;
}

/** The campaign being played, if it is still there and not put away. */
export function getCurrentCampaign(): LoadedCampaign | undefined {
  const id = getChoices().campaignId;
  return campaigns?.find((campaign) => campaign.id === id && !campaign.archived);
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
  loaded = true;
}

/** Runs a change and reads the campaigns again; false when it did not go through. */
export async function changeCampaigns(operation: () => Promise<void>): Promise<boolean> {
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
export const ask = (request: Promise<void>): Promise<boolean> =>
  request.then(
    () => true,
    (error: unknown) => {
      console.error(error);
      return false;
    }
  );

export async function toTrash(deletion: Parameters<typeof deleteToTrash>[0]): Promise<void> {
  await deleteToTrash(deletion);
  // The trash keeps its own failures to itself.
  if (trashFailed()) throw new Error('Not deleted');
}

/** Creates or changes a campaign; a new one becomes the campaign being played. Undoable. */
export function saveCampaign(draft: CampaignDraft): Promise<boolean> {
  if (isDetached()) return ask(callMain('campaigns.save', draft));
  return changeCampaigns(async () => {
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
    recordCreation(after, 'history.campaignAdd');
  });
}

/** Undoing a creation puts the campaign in the trash, where it can still be found. */
export function recordCreation(
  campaign: Pick<Campaign, 'id' | 'name'>,
  key: 'history.campaignAdd' | 'history.campaignCopy' | 'history.campaignImport'
): void {
  const deletion = deletionOf(campaign);
  let trashed: string | undefined;
  record({
    description: { key, values: { name: campaign.name } },
    subject: campaign.id,
    scope: campaign.id,
    undo: async () => {
      trashed = await discard(deletion, trashed);
      await refreshCampaigns();
    },
    redo: async () => {
      await recover(trashed!);
      await refreshCampaigns();
    }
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
  return changeCampaigns(async () => {
    const campaign = await store.find(id);
    if (campaign) await toTrash(deletionOf(campaign));
  }).then(() => undefined);
}

export function saveStoryItem(draft: StoryDraft): Promise<boolean> {
  if (isDetached()) return ask(callMain('story.save', draft));
  const { campaignId, level } = draft;
  return changeCampaigns(async () => {
    const before = draft.isNew ? undefined : await store.findItem(campaignId, level, draft.id);
    if (!draft.isNew && !before) throw new Error('This item is gone');
    let after = toStoryItem(draft, before);
    if (before) await store.update(campaignId, level, after);
    else {
      after = await store.add(campaignId, level, after);
      // A new scene is the one being played.
      if (level === 'scene') await store.setCurrentScene(campaignId, after.id);
    }
    const write = () =>
      before ? store.update(campaignId, level, after) : store.insert(campaignId, level, after);
    const revert = () =>
      before ? store.update(campaignId, level, before) : store.remove(campaignId, level, after.id);
    record({
      description: {
        key: `history.story.${level}${before ? 'Edit' : 'Add'}`,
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
export function moveStoryItem({ campaignId, level, id }: ItemRef, step: -1 | 1): Promise<void> {
  if (isDetached()) return tellMain('story.move', { campaignId, level, id, step });
  return changeCampaigns(() => store.move(campaignId, level, id, step)).then(() => undefined);
}

/** To the trash of the campaign with all it holds, hence undoable. */
export function deleteStoryItem({ campaignId, level, id }: ItemRef): Promise<void> {
  if (isDetached()) return tellMain('story.delete', { campaignId, level, id });
  return changeCampaigns(async () => {
    const item = await store.findItem(campaignId, level, id);
    if (!item) return;
    await toTrash({ kind: level, label: item.name, payload: item, campaign: campaignId });
  }).then(() => undefined);
}

/** Plays a scene, and its campaign with it; `''` leaves the scene. Not undoable. */
export async function playScene(campaignId: string, sceneId: string): Promise<void> {
  if (isDetached()) return tellMain('story.play', { campaignId, sceneId });
  const done = await changeCampaigns(() => store.setCurrentScene(campaignId, sceneId));
  if (done && sceneId) await setCurrentCampaign(campaignId);
}

export function setCampaignTension(campaignId: string, level: number): Promise<void> {
  if (isDetached()) return tellMain('campaigns.tension', { campaignId, level });
  return changeCampaigns(() => store.setTension(campaignId, level)).then(() => undefined);
}

/** The campaign and scene being played, to note on what happens now. */
export function getPlayContext() {
  return playContext(getCurrentCampaign());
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
