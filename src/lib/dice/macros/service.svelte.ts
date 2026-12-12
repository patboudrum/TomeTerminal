/** The macros as the interface uses them. The main window reads and writes; others mirror them. */
import { isTauri } from '$lib/app-info';
import { record } from '$lib/history/undo.svelte';
import { getLocale } from '$lib/i18n';
import { openLibrary } from '$lib/storage/library';
import {
  afterTrashRefresh,
  deleteToTrash,
  hasFailed as trashFailed
} from '$lib/trash/service.svelte';
import { isDetached, tellMain } from '$lib/windows/client';
import {
  createMacroStore,
  fromDraft,
  MACRO_KIND,
  sortMacros,
  type Macro,
  type MacroDraft
} from './store';

const store = createMacroStore(openLibrary);

/** `null` until loaded, or when the library cannot be opened. */
let macros = $state.raw<readonly Macro[] | null>(null);
let failed = $state(false);

/** Favorites first, then by name in the current language. */
export function getMacros(): readonly Macro[] | null {
  return macros && sortMacros(macros, getLocale());
}

/** True when the last change did not go through. */
export function macrosFailed(): boolean {
  return failed;
}

export async function refreshMacros(): Promise<void> {
  if (!isTauri() || isDetached()) return;
  try {
    macros = await store.list();
  } catch (error) {
    console.error(error);
    macros = null;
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
  await refreshMacros();
}

export function saveMacro(draft: MacroDraft): Promise<void> {
  if (isDetached()) return tellMain('dice.macro.save', draft);
  return attempt(async () => {
    const before = draft.id ? await store.find(draft.id) : undefined;
    const after = fromDraft(draft, before);
    const write = () => (before ? store.update(after) : store.insert(after));
    const revert = () => (before ? store.update(before) : store.remove(after.id));
    await write();
    record({
      description: {
        key: before ? 'history.macroEdit' : 'history.macroAdd',
        values: { name: after.name }
      },
      subject: after.id,
      undo: () => revert().then(refreshMacros),
      redo: () => write().then(refreshMacros)
    });
  });
}

/** Not recorded for undo: the same button undoes it. */
export function toggleFavorite(id: string): Promise<void> {
  if (isDetached()) return tellMain('dice.macro.favorite', id);
  return attempt(async () => {
    const macro = await store.find(id);
    if (macro) await store.update({ ...macro, favorite: !macro.favorite });
  });
}

/** To the trash, hence undoable. */
export function deleteMacro(id: string): Promise<void> {
  if (isDetached()) return tellMain('dice.macro.delete', id);
  return attempt(async () => {
    const macro = await store.find(id);
    if (!macro) return;
    await deleteToTrash({ kind: MACRO_KIND, label: macro.name, payload: macro });
    // The trash keeps its own failures to itself.
    if (trashFailed()) throw new Error('The macro was not deleted');
  });
}

/** In a detached window: shows what the main one read. */
export function mirrorMacros(next: readonly Macro[] | null, nextFailed: boolean): void {
  macros = next;
  failed = nextFailed;
}

// Deleting, undoing and restoring all go through the trash; so does a change of data folder.
afterTrashRefresh(refreshMacros);
