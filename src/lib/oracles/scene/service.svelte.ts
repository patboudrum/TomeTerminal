/**
 * The threads and characters in play: those of the current campaign, else the free ones kept in
 * the library. The main window writes; others mirror.
 */
import { isTauri } from '$lib/app-info';
import { editElementDraft, newElementDraft } from '$lib/campaigns/draft';
import { deleteElement, saveElement, toggleElement } from '$lib/campaigns/element-service.svelte';
import { elementFromSceneItem, sceneItemsOf } from '$lib/campaigns/elements';
import {
  campaignsFailed,
  getCurrentCampaign,
  refreshCampaigns
} from '$lib/campaigns/service.svelte';
import { campaignStore } from '$lib/campaigns/tauri';
import { record } from '$lib/history/undo.svelte';
import { openLibrary } from '$lib/storage/library';
import {
  afterTrashRefresh,
  deleteToTrash,
  hasFailed as trashFailed
} from '$lib/trash/service.svelte';
import { isDetached, tellMain } from '$lib/windows/client';
import type { SceneItem } from '../types';
import { createSceneStore, fromDraft, SCENE_KIND, type SceneDraft } from './store';

const store = createSceneStore(openLibrary);

/** The free lists; `null` until loaded, or when the library cannot be opened. */
let items = $state.raw<readonly SceneItem[] | null>(null);
let failed = $state(false);

export function getSceneItems(): readonly SceneItem[] | null {
  const campaign = getCurrentCampaign();
  return campaign ? sceneItemsOf(campaign.elements) : items;
}

/** What is kept outside any campaign, whether or not one is being played. */
export function getFreeItems(): readonly SceneItem[] | null {
  return items;
}

/** True when the last change did not go through. */
export function sceneFailed(): boolean {
  return failed;
}

export async function refreshScene(): Promise<void> {
  if (!isTauri() || isDetached()) return;
  try {
    items = await store.list();
  } catch (error) {
    console.error(error);
    items = null;
  }
}

async function attempt(operation: () => Promise<void>): Promise<void> {
  try {
    await operation();
    failed = false;
  } catch (error) {
    console.error(error);
    failed = true;
  }
  await refreshScene();
}

export async function saveSceneItem(draft: SceneDraft): Promise<void> {
  if (isDetached()) return tellMain('scene.save', draft);
  const campaign = getCurrentCampaign();
  if (campaign) {
    const element = campaign.elements.find(({ id }) => id === draft.id);
    // Renaming here keeps the description written on the campaign screen.
    const base = element
      ? editElementDraft(campaign.id, element)
      : newElementDraft(campaign.id, draft.kind);
    failed = !(await saveElement({ ...base, name: draft.name }));
    return;
  }
  return attempt(async () => {
    const before = draft.id ? await store.find(draft.id) : undefined;
    const after = fromDraft(draft, before);
    const write = () => (before ? store.update(after) : store.insert(after));
    const revert = () => (before ? store.update(before) : store.remove(after.id));
    await write();
    record({
      description: {
        key: before ? 'history.sceneEdit' : 'history.sceneAdd',
        values: { name: after.name }
      },
      subject: after.id,
      undo: () => revert().then(refreshScene),
      redo: () => write().then(refreshScene)
    });
  });
}

/** Resolves or reopens. Not recorded for undo: the same button undoes it. */
export async function toggleSceneItem(id: string): Promise<void> {
  if (isDetached()) return tellMain('scene.toggle', id);
  const campaign = getCurrentCampaign();
  if (campaign) {
    failed = !(await toggleElement(campaign.id, id));
    return;
  }
  return attempt(async () => {
    const item = await store.find(id);
    if (item) await store.update({ ...item, active: !item.active });
  });
}

/** To the trash, hence undoable. */
export async function deleteSceneItem(id: string): Promise<void> {
  if (isDetached()) return tellMain('scene.delete', id);
  const campaign = getCurrentCampaign();
  if (campaign) {
    await deleteElement(campaign.id, id);
    failed = campaignsFailed();
    return;
  }
  return attempt(async () => {
    const item = await store.find(id);
    if (!item) return;
    await deleteToTrash({ kind: SCENE_KIND, label: item.name, payload: item });
    // The trash keeps its own failures to itself.
    if (trashFailed()) throw new Error('The item was not deleted');
  });
}

/**
 * Moves the free lists into the current campaign, undoably. Each way writes the destination
 * first: a failure then leaves a copy on both sides rather than none.
 */
export async function adoptSceneItems(): Promise<void> {
  if (isDetached()) return tellMain('scene.adopt');
  const campaign = getCurrentCampaign();
  if (!campaign) return;
  return attempt(async () => {
    const moved = await store.list();
    if (moved.length === 0) return;
    const ids = moved.map((item) => item.id);
    const refresh = () => Promise.all([refreshScene(), refreshCampaigns()]).then(() => undefined);
    const move = async () => {
      await campaignStore.adoptElements(campaign.id, moved.map(elementFromSceneItem));
      await store.removeAll(ids);
    };
    const back = async () => {
      await store.insertAll(moved);
      await campaignStore.removeElements(campaign.id, ids);
    };
    await move().finally(refreshCampaigns);
    record({
      description: { key: 'history.sceneAdopt', values: { name: campaign.name } },
      scope: campaign.id,
      undo: () => back().then(refresh),
      redo: () => move().then(refresh)
    });
  });
}

/** In a detached window: shows what the main one read. */
export function mirrorScene(next: readonly SceneItem[] | null, nextFailed: boolean): void {
  items = next;
  failed = nextFailed;
}

// Deleting, undoing and restoring all go through the trash; so does a change of data folder.
afterTrashRefresh(refreshScene);
