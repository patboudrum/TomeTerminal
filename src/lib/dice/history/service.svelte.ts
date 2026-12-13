/** The history as the interface uses it. The main window reads and writes; others mirror it. */
import { isTauri } from '$lib/app-info';
import { getPlayContext } from '$lib/campaigns/service.svelte';
import { t } from '$lib/i18n';
import { openLibrary } from '$lib/storage/library';
import {
  afterTrashRefresh,
  deleteToTrash,
  hasFailed as trashFailed
} from '$lib/trash/service.svelte';
import { isDetached, tellMain } from '$lib/windows/client';
import { createRollStore, type Page, type Roll } from './store';

const PAGE_SIZE = 50;

const store = createRollStore(openLibrary);

/** `null` until loaded, or when the library cannot be opened. */
let page = $state.raw<Page | null>(null);
let failed = $state(false);
let limit = PAGE_SIZE;
let latestRead = 0;

export function getHistory(): Page | null {
  return page;
}

/** True when the history could not be updated. */
export function historyFailed(): boolean {
  return failed;
}

export async function refreshHistory(): Promise<void> {
  if (!isTauri() || isDetached()) return;
  const read = ++latestRead;
  let next: Page | null = null;
  try {
    next = await store.page(limit);
  } catch (error) {
    console.error(error);
  }
  // A slower, older read must not replace a newer one.
  if (read === latestRead) page = next;
}

async function attempt(operation: () => Promise<void>): Promise<void> {
  try {
    await operation();
    failed = false;
  } catch (error) {
    console.error(error);
    failed = true;
  }
}

/** In the main window only: detached windows send their rolls there. */
export async function recordRoll(roll: Roll): Promise<void> {
  if (!isTauri()) return;
  // Read here, in the main window, which knows what is being played.
  const context = getPlayContext();
  await attempt(() => store.add({ ...roll, ...(context && { context }) }));
  await refreshHistory();
}

export function showMoreRolls(): Promise<void> {
  if (isDetached()) return tellMain('dice.more');
  limit += PAGE_SIZE;
  return refreshHistory();
}

/** To the trash, hence undoable. */
export function clearRolls(): Promise<void> {
  if (isDetached()) return tellMain('dice.clear');
  return attempt(async () => {
    const deletion = await store.clearing((count) => t('dice.history.count', { count }));
    if (!deletion) return;
    await deleteToTrash(deletion);
    // The trash keeps its own failures to itself.
    if (trashFailed()) throw new Error('The history was not cleared');
  });
}

/** In a detached window: shows what the main one read. */
export function mirrorRolls(next: Page | null, nextFailed: boolean): void {
  page = next;
  failed = nextFailed;
}

// Clearing, undoing and restoring all go through the trash; so does a change of data folder.
afterTrashRefresh(refreshHistory);
