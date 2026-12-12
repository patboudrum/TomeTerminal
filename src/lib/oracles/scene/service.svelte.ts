/** The threads and characters as the interface uses them. The main window writes; others mirror. */
import { isTauri } from '$lib/app-info';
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

/** `null` until loaded, or when the library cannot be opened. */
let items = $state.raw<readonly SceneItem[] | null>(null);
let failed = $state(false);

export function getSceneItems(): readonly SceneItem[] | null {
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

export function saveSceneItem(draft: SceneDraft): Promise<void> {
  if (isDetached()) return tellMain('scene.save', draft);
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
export function toggleSceneItem(id: string): Promise<void> {
  if (isDetached()) return tellMain('scene.toggle', id);
  return attempt(async () => {
    const item = await store.find(id);
    if (item) await store.update({ ...item, active: !item.active });
  });
}

/** To the trash, hence undoable. */
export function deleteSceneItem(id: string): Promise<void> {
  if (isDetached()) return tellMain('scene.delete', id);
  return attempt(async () => {
    const item = await store.find(id);
    if (!item) return;
    await deleteToTrash({ kind: SCENE_KIND, label: item.name, payload: item });
    // The trash keeps its own failures to itself.
    if (trashFailed()) throw new Error('The item was not deleted');
  });
}

/** In a detached window: shows what the main one read. */
export function mirrorScene(next: readonly SceneItem[] | null, nextFailed: boolean): void {
  items = next;
  failed = nextFailed;
}

// Deleting, undoing and restoring all go through the trash; so does a change of data folder.
afterTrashRefresh(refreshScene);
