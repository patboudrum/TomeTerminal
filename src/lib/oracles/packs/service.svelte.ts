/**
 * The imported packs as the interface uses them. The main window reads and writes; others mirror
 * them, and send it what they imported.
 */
import { isTauri } from '$lib/app-info';
import { record } from '$lib/history/undo.svelte';
import { getLocale, t, type MessageKey, type MessageValues } from '$lib/i18n';
import { openLibrary } from '$lib/storage/library';
import { tauriFiles } from '$lib/storage/tauri';
import {
  afterTrashRefresh,
  deleteToTrash,
  hasFailed as trashFailed
} from '$lib/trash/service.svelte';
import { callMain, isDetached, tellMain } from '$lib/windows/client';
import { BUILTIN_PACK_ID, exportableCopy } from '../builtin';
import { PackError, parsePack, readPack, writePack, type OraclePack } from '../pack';
import { createPackStore, PACK_KIND, toKeep } from './store';

const store = createPackStore(openLibrary);

/** What the last import or export did, said in the window where it was asked. */
export interface PackStatus {
  readonly key: MessageKey;
  readonly values?: MessageValues;
  readonly failed?: boolean;
}

/** `null` until loaded, or when the library cannot be opened. */
let packs = $state.raw<readonly OraclePack[] | null>(null);
let failed = $state(false);
let status = $state.raw<PackStatus | null>(null);

export function getPacks(): readonly OraclePack[] | null {
  return packs;
}

/** True when the last change did not go through. */
export function packsFailed(): boolean {
  return failed;
}

export function getPackStatus(): PackStatus | null {
  return status;
}

export async function refreshPacks(): Promise<void> {
  if (!isTauri() || isDetached()) return;
  try {
    packs = (await store.list()).map(({ pack }) => pack);
  } catch (error) {
    console.error(error);
    packs = null;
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
  await refreshPacks();
  return !failed;
}

/** In the main window: adds the pack, or replaces the one of the same id. Undoable. */
export function savePack(data: OraclePack): Promise<boolean> {
  return attempt(async () => {
    const pack = parsePack(data);
    if (pack.id === BUILTIN_PACK_ID) throw new PackError('reservedId', 'id');
    const before = await store.find(pack.id);
    const after = toKeep(pack, before);
    const write = () => store.put(after);
    const revert = () => (before ? store.put(before) : store.remove(pack.id));
    await write();
    record({
      description: {
        key: before ? 'history.packReplace' : 'history.packAdd',
        values: { name: pack.name }
      },
      subject: pack.id,
      undo: () => revert().then(refreshPacks),
      redo: () => write().then(refreshPacks)
    });
  });
}

/** Why a file was not imported, in the words of the interface. */
function refusal(error: unknown): PackStatus {
  if (error instanceof PackError) {
    return {
      key: `oracle.packs.error.${error.code}`,
      values: { field: error.field ?? '' },
      failed: true
    };
  }
  const tooLarge = String(error).includes('tooLarge');
  return { key: tooLarge ? 'oracle.packs.error.tooLarge' : 'oracle.packs.failed', failed: true };
}

export async function importPack(): Promise<void> {
  status = null;
  try {
    const file = await tauriFiles.open(t('oracle.packs.import.title'), [
      { name: t('oracle.packs.files'), extensions: ['json'] }
    ]);
    if (!file) return;
    const pack = readPack(file.contents);
    if (pack.id === BUILTIN_PACK_ID) throw new PackError('reservedId', 'id');
    const replaced = packs?.some(({ id }) => id === pack.id) ?? false;
    if (isDetached()) await callMain('packs.save', pack);
    else if (!(await savePack(pack))) throw new Error('The pack was not saved');
    status = {
      key: replaced ? 'oracle.packs.replaced' : 'oracle.packs.imported',
      values: { name: pack.name }
    };
  } catch (error) {
    console.error(error);
    status = refusal(error);
  }
}

export async function exportPack(pack: OraclePack): Promise<void> {
  status = null;
  try {
    const copy = exportableCopy(pack);
    const saved = await tauriFiles.save(
      t('oracle.packs.export.title'),
      `${copy.id}.${getLocale()}.json`,
      [{ name: 'JSON', extensions: ['json'] }],
      writePack(copy)
    );
    if (saved) status = { key: 'oracle.packs.exported' };
  } catch (error) {
    console.error(error);
    status = { key: 'oracle.packs.failed', failed: true };
  }
}

/** To the trash, hence undoable. */
export async function deletePack(id: string): Promise<void> {
  status = null;
  if (isDetached()) return tellMain('packs.delete', id);
  await attempt(async () => {
    const stored = await store.find(id);
    if (!stored) return;
    await deleteToTrash({ kind: PACK_KIND, label: stored.pack.name, payload: stored });
    // The trash keeps its own failures to itself.
    if (trashFailed()) throw new Error('The pack was not deleted');
  });
}

/** In a detached window: shows what the main one read. */
export function mirrorPacks(next: readonly OraclePack[] | null, nextFailed: boolean): void {
  packs = next;
  failed = nextFailed;
}

// Deleting, undoing and restoring all go through the trash; so does a change of data folder.
afterTrashRefresh(refreshPacks);
