/** The tables as the interface uses them. The main window reads and writes; others mirror them. */
import { isTauri } from '$lib/app-info';
import { record } from '$lib/history/undo.svelte';
import { t, type MessageKey, type MessageValues } from '$lib/i18n';
import { openLibrary } from '$lib/storage/library';
import {
  afterTrashRefresh,
  deleteToTrash,
  getEntries,
  hasFailed as trashFailed
} from '$lib/trash/service.svelte';
import { callMain, isDetached, tellMain } from '$lib/windows/client';
import {
  checkDraft,
  copyOf,
  FILING_LIMITS,
  fromDraft,
  type StoredTable,
  type TableDraft
} from './draft';
import { planImport, type ImportOptions } from '../exchange/plan';
import type { Candidate } from '../exchange/types';
import { createTableStore, TABLE_KIND } from './store';

const store = createTableStore(openLibrary);

/** `null` until loaded, or when the library cannot be opened. */
let tables = $state.raw<readonly StoredTable[] | null>(null);
let failed = $state(false);

export function getTables(): readonly StoredTable[] | null {
  return tables;
}

/** True when the last change did not go through. */
export function tablesFailed(): boolean {
  return failed;
}

export async function refreshTables(): Promise<void> {
  if (!isTauri() || isDetached()) return;
  try {
    tables = await store.list();
  } catch (error) {
    console.error(error);
    tables = null;
  }
}

/** Runs a change and rereads the tables; says whether it went through. */
async function attempt(operation: () => Promise<void>): Promise<boolean> {
  try {
    await operation();
    failed = false;
  } catch (error) {
    console.error(error);
    failed = true;
  }
  await refreshTables();
  return !failed;
}

/** Does a change and makes it undoable. */
async function commit(
  key: MessageKey,
  values: MessageValues,
  subject: string,
  write: () => Promise<void>,
  revert: () => Promise<void>
): Promise<void> {
  await write();
  record({
    description: { key, values },
    subject,
    undo: () => revert().then(refreshTables),
    redo: () => write().then(refreshTables)
  });
}

const addition = (stored: StoredTable) =>
  commit(
    'history.tableAdd',
    { name: stored.table.name },
    stored.table.id,
    () => store.insert(stored),
    () => store.remove(stored.table.id)
  );

/** False when it was not saved: the draft is then worth keeping. */
export function saveTable(draft: TableDraft): Promise<boolean> {
  if (isDetached()) {
    return callMain('tables.save', draft).then(
      () => true,
      (error: unknown) => {
        console.error(error);
        return false;
      }
    );
  }
  return attempt(async () => {
    // Checked against the tables as they are now, whatever the window that asks has seen.
    const others = (await store.list()).map((stored) => stored.table);
    if (checkDraft(draft, others)) throw new Error('The table cannot be saved');
    if (draft.isNew) return addition(fromDraft(draft));
    const before = await store.find(draft.id);
    // Deleted meanwhile: writing it again would clash with its entry in the trash.
    if (!before) throw new Error('The table no longer exists');
    const after = fromDraft(draft, before);
    await commit(
      'history.tableEdit',
      { name: after.table.name },
      draft.id,
      () => store.update(after),
      () => store.update(before)
    );
  });
}

export interface ImportRequest {
  readonly candidates: readonly Candidate[];
  readonly options: ImportOptions;
}

/** The ids the trash holds: a table restored from there must find its place free. */
const trashedIds = () =>
  (getEntries() ?? [])
    .filter((entry) => entry.kind === TABLE_KIND)
    .map((entry) => (entry.payload as StoredTable).table.id);

/** Writes the tables of a file in one change, undone in one too. */
export function importTables(request: ImportRequest): Promise<boolean> {
  if (isDetached()) {
    return callMain('tables.import', request).then(
      () => true,
      (error: unknown) => {
        console.error(error);
        return false;
      }
    );
  }
  return attempt(async () => {
    // Planned again from the library as it is now.
    const { added, replaced, loop } = planImport(
      { candidates: request.candidates, failures: [] },
      await store.list(),
      request.options,
      (name) => t('tables.copyName', { name }),
      trashedIds()
    );
    if (loop) throw new Error('The import would link tables in a loop');
    const count = added.length + replaced.length;
    if (count === 0) return;
    const after = replaced.map((change) => change.after);
    const before = replaced.map((change) => change.before);
    await commit(
      'history.tableImport',
      { count },
      `import:${crypto.randomUUID()}`,
      () => store.write({ added, updated: after }),
      () => store.write({ removed: added.map((stored) => stored.table.id), updated: before })
    );
  });
}

/** The caller chooses the identity of the copy, so that it can show it. */
export function duplicateTable(id: string, copyId: string, name: string): Promise<void> {
  if (isDetached()) return tellMain('tables.duplicate', { id, copyId, name });
  return attempt(async () => {
    const original = await store.find(id);
    if (original) await addition(copyOf(original, copyId, name));
  }).then(() => undefined);
}

/** Not recorded for undo: the same button undoes it. */
export function toggleTableFavorite(id: string): Promise<void> {
  if (isDetached()) return tellMain('tables.favorite', id);
  return attempt(async () => {
    const stored = await store.find(id);
    if (stored) await store.update({ ...stored, favorite: !stored.favorite });
  }).then(() => undefined);
}

/** An empty new name takes the tables out of the folder; an existing one merges them. */
export function renameFolder(from: string, to: string): Promise<void> {
  if (isDetached()) return tellMain('tables.folder', { from, to });
  return attempt(async () => {
    const name = to.trim().slice(0, FILING_LIMITS.folder);
    if (name === from) return;
    const ids = (await store.list()).filter((s) => s.folder === from).map((s) => s.table.id);
    if (ids.length === 0) return;
    await commit(
      'history.folderRename',
      { name: from },
      `folder:${from}`,
      () => store.moveToFolder(ids, name),
      () => store.moveToFolder(ids, from)
    );
  }).then(() => undefined);
}

/** To the trash, hence undoable. */
export function deleteTable(id: string): Promise<void> {
  if (isDetached()) return tellMain('tables.delete', id);
  return attempt(async () => {
    const stored = await store.find(id);
    if (!stored) return;
    await deleteToTrash({ kind: TABLE_KIND, label: stored.table.name, payload: stored });
    // The trash keeps its own failures to itself.
    if (trashFailed()) throw new Error('The table was not deleted');
  }).then(() => undefined);
}

/** In a detached window: shows what the main one read. */
export function mirrorTables(next: readonly StoredTable[] | null, nextFailed: boolean): void {
  tables = next;
  failed = nextFailed;
}

// Deleting, undoing and restoring all go through the trash; so does a change of data folder.
afterTrashRefresh(refreshTables);
