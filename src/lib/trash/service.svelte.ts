/** The trash as the interface uses it: reactive content, and every operation undoable. */
import { isTauri } from '$lib/app-info';
import { clearHistory, forget, record, type Description } from '$lib/history/undo.svelte';
import { closeLibrary, openLibrary } from '$lib/storage/library';
import { isDetached, tellMain } from '$lib/windows/client';
import { KIND_LABELS, KINDS } from './kinds';
import { createTrash, type Deletion, type TrashEntry } from './trash';

const trash = createTrash(openLibrary, KINDS);

/** `null` until loaded, or when the library cannot be opened. */
let entries = $state.raw<readonly TrashEntry[] | null>(null);
let failed = $state(false);

export function getEntries(): readonly TrashEntry[] | null {
  return entries;
}

/** True when the last operation did not go through. */
export function hasFailed(): boolean {
  return failed;
}

const followers: (() => unknown)[] = [];

/** For the modules whose items come and go with the trash: runs after each of its operations. */
export function afterTrashRefresh(follower: () => unknown): void {
  followers.push(follower);
}

export async function refreshTrash(): Promise<void> {
  if (!isTauri()) return;
  if (isDetached()) return tellMain('trash.refresh');
  try {
    entries = await trash.list();
  } catch (error) {
    console.error(error);
    entries = null;
  }
  followers.forEach((follower) => void follower());
}

async function attempt(operation: () => Promise<void>): Promise<void> {
  try {
    await operation();
    failed = false;
  } catch (error) {
    console.error(error);
    failed = true;
  }
  await refreshTrash();
}

const describe = (key: 'history.delete' | 'history.restore', name: string): Description => ({
  key,
  values: { name }
});

// The undo and redo of an action must refresh the screen too.
const then = (operation: () => Promise<unknown>) => async () => {
  await operation();
  await refreshTrash();
};

/** The way for modules to delete something: to the trash, and undoable. */
export function deleteToTrash(deletion: Deletion): Promise<void> {
  if (isDetached()) return tellMain('trash.delete', deletion);
  return attempt(async () => {
    const id = await trash.move(deletion);
    record({
      description: describe('history.delete', deletion.label),
      subject: id,
      undo: then(() => trash.restore(id)),
      redo: then(() => trash.move(deletion, id))
    });
  });
}

export function restoreFromTrash(id: string): Promise<void> {
  if (isDetached()) return tellMain('trash.restore', id);
  return attempt(async () => {
    const entry = await trash.restore(id);
    record({
      description: describe('history.restore', entry.label),
      subject: id,
      undo: then(() => trash.move(entry, id)),
      redo: then(() => trash.restore(id))
    });
  });
}

export function purgeFromTrash(id: string): Promise<void> {
  if (isDetached()) return tellMain('trash.purge', id);
  return attempt(async () => {
    await trash.purge(id);
    forget(id);
  });
}

export function emptyTrash(): Promise<void> {
  if (isDetached()) return tellMain('trash.empty');
  return attempt(async () => {
    const ids = entries?.map((entry) => entry.id) ?? [];
    await trash.empty();
    ids.forEach(forget);
  });
}

/** What was open belongs to the previous data folder. */
export async function onDataFolderChanged(): Promise<void> {
  if (isDetached()) return tellMain('dataFolderChanged');
  closeLibrary();
  clearHistory();
  await refreshTrash();
}

export function getKindLabel(kind: string) {
  return KIND_LABELS[kind];
}

/** In a detached window: shows the trash read by the main one. */
export function mirrorTrash(next: readonly TrashEntry[] | null, nextFailed: boolean): void {
  entries = next;
  failed = nextFailed;
}
