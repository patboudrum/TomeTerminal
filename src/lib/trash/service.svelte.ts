/** The trash as the interface uses it: reactive content, and every operation undoable. */
import { isTauri } from '$lib/app-info';
import { clearHistory, forget, record, type Description } from '$lib/history/undo.svelte';
import { campaignStore } from '$lib/campaigns/tauri';
import { closeLibrary, openLibrary } from '$lib/storage/library';
import { isDetached, tellMain } from '$lib/windows/client';
import { KIND_LABELS, kindsOf } from './kinds';
import { createTrashes, type PlacedDeletion, type PlacedEntry } from './several';
import { createTrash } from './trash';

/** The trash of a campaign, or the library's. */
const trashOf = (campaign?: string) =>
  createTrash(campaign ? () => campaignStore.open(campaign) : openLibrary, kindsOf(campaign));

const trashes = createTrashes(campaignStore.ids, trashOf);

/** `null` until loaded, or when the library cannot be opened. */
let entries = $state.raw<readonly PlacedEntry[] | null>(null);
let failed = $state(false);
/** The last restoration failed because what held the item is itself gone or in the trash. */
let orphaned = $state(false);

export function getEntries(): readonly PlacedEntry[] | null {
  return entries;
}

/** Why it did not, when that is known: something else has to be restored first. */
export function needsParent(): boolean {
  return orphaned;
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
    entries = await trashes.list();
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
    orphaned = false;
  } catch (error) {
    console.error(error);
    failed = true;
    orphaned = /foreign key/i.test(String(error));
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

/** For a module's own undo and redo: to the trash and back without recording an action. */
export async function discard(deletion: PlacedDeletion, id?: string): Promise<string> {
  const used = await trashOf(deletion.campaign).move(deletion, id);
  await refreshTrash();
  return used;
}

export async function recover(id: string, campaign?: string): Promise<void> {
  await trashOf(campaign).restore(id);
  await refreshTrash();
}

const campaignOf = (id: string) => entries?.find((entry) => entry.id === id)?.campaign;

/** The way for modules to delete something: to the trash, and undoable. */
export function deleteToTrash(deletion: PlacedDeletion): Promise<void> {
  if (isDetached()) return tellMain('trash.delete', deletion);
  return attempt(async () => {
    const { campaign } = deletion;
    const trash = trashOf(campaign);
    const id = await trash.move(deletion);
    record({
      description: describe('history.delete', deletion.label),
      subject: id,
      ...(campaign && { scope: campaign }),
      undo: then(() => trash.restore(id)),
      redo: then(() => trash.move(deletion, id))
    });
  });
}

export function restoreFromTrash(id: string): Promise<void> {
  if (isDetached()) return tellMain('trash.restore', id);
  return attempt(async () => {
    const campaign = campaignOf(id);
    const trash = trashOf(campaign);
    const entry = await trash.restore(id);
    record({
      description: describe('history.restore', entry.label),
      subject: id,
      ...(campaign && { scope: campaign }),
      undo: then(() => trash.move(entry, id)),
      redo: then(() => trash.restore(id))
    });
  });
}

/** Drops the actions about what is about to be gone for good. */
function forgetEntries(gone: readonly PlacedEntry[]): void {
  for (const { id, kind, payload, campaign } of gone) {
    forget(id);
    const scope = kindsOf(campaign)[kind]?.scopeOf?.(payload);
    if (scope) forget(scope);
  }
}

export function purgeFromTrash(id: string): Promise<void> {
  if (isDetached()) return tellMain('trash.purge', id);
  return attempt(async () => {
    const entry = entries?.find((candidate) => candidate.id === id);
    await trashOf(entry?.campaign).purge(id);
    if (entry) forgetEntries([entry]);
    else forget(id);
  });
}

export function emptyTrash(): Promise<void> {
  if (isDetached()) return tellMain('trash.empty');
  return attempt(async () => {
    const gone = entries ?? [];
    await trashes.empty(gone);
    forgetEntries(gone);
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
export function mirrorTrash(
  next: readonly PlacedEntry[] | null,
  nextFailed: boolean,
  nextOrphaned: boolean
): void {
  entries = next;
  failed = nextFailed;
  orphaned = nextOrphaned;
}
