/** The history as the interface uses it. The main window reads and writes; others mirror it. */
import { isTauri } from '$lib/app-info';
import { t } from '$lib/i18n';
import { openLibrary } from '$lib/storage/library';
import {
  afterTrashRefresh,
  deleteToTrash,
  hasFailed as trashFailed
} from '$lib/trash/service.svelte';
import { isDetached, tellMain } from '$lib/windows/client';
import type { OracleEntry } from '../types';
import { createOracleStore, type Page } from './store';

const PAGE_SIZE = 50;

const store = createOracleStore(openLibrary);

/** `null` until loaded, or when the library cannot be opened. */
let page = $state.raw<Page | null>(null);
let failed = $state(false);
let limit = PAGE_SIZE;
let latestRead = 0;

export function getOracleHistory(): Page | null {
  return page;
}

/** True when the history could not be updated. */
export function oracleHistoryFailed(): boolean {
  return failed;
}

export async function refreshOracleHistory(): Promise<void> {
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

/** In the main window only: detached windows send their entries there. */
export async function recordEntry(entry: OracleEntry): Promise<void> {
  if (!isTauri()) return;
  await attempt(() => store.add(entry));
  await refreshOracleHistory();
}

export function showMoreEntries(): Promise<void> {
  if (isDetached()) return tellMain('oracle.more');
  limit += PAGE_SIZE;
  return refreshOracleHistory();
}

/** To the trash, hence undoable. */
export function clearOracleHistory(): Promise<void> {
  if (isDetached()) return tellMain('oracle.clear');
  return attempt(async () => {
    const deletion = await store.clearing((count) => t('oracle.history.count', { count }));
    if (!deletion) return;
    await deleteToTrash(deletion);
    // The trash keeps its own failures to itself.
    if (trashFailed()) throw new Error('The oracle history was not cleared');
  });
}

/** In a detached window: shows what the main one read. */
export function mirrorOracleHistory(next: Page | null, nextFailed: boolean): void {
  page = next;
  failed = nextFailed;
}

// Clearing, undoing and restoring all go through the trash; so does a change of data folder.
afterTrashRefresh(refreshOracleHistory);
