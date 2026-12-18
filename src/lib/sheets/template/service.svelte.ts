/** The template library as the screen uses it. Only the main window reads and writes. */
import { isTauri } from '$lib/app-info';
import { record } from '$lib/history/undo.svelte';
import { openLibrary } from '$lib/storage/library';
import { tauriSheets } from '$lib/storage/tauri';
import {
  afterTrashRefresh,
  deleteToTrash,
  hasFailed as trashFailed
} from '$lib/trash/service.svelte';
import { fingerprint } from '../fingerprint';
import { PackError, type TemplatePack } from '../pack/pack';
import { decodePicked } from '../picked';
import { createTemplateLibrary, type PdfSource } from './library';
import { createTemplateStore, TEMPLATE_KIND } from './store';
import type { PdfRef, StoredTemplate, Variable, Zone } from './types';

const store = createTemplateStore(openLibrary);

const library = createTemplateLibrary({
  store,
  fingerprint,
  files: {
    keep: tauriSheets.keep,
    read: async (file) => {
      const picked = decodePicked(await tauriSheets.read(file));
      if (!picked) throw new Error('empty PDF message');
      return picked.bytes;
    },
    erase: tauriSheets.erase
  }
});

/** `null` until loaded, or when the library cannot be opened. */
let templates = $state.raw<readonly StoredTemplate[] | null>(null);
let failed = $state(false);

export function getTemplates(): readonly StoredTemplate[] | null {
  return templates;
}

/** True when the last change did not go through. */
export function templatesFailed(): boolean {
  return failed;
}

export async function refreshTemplates(): Promise<void> {
  if (!isTauri()) return;
  try {
    templates = await store.list();
  } catch (error) {
    console.error(error);
    templates = null;
  }
}

/** Runs a change and rereads the library; says whether it went through. */
async function attempt<T>(operation: () => Promise<T>): Promise<T | undefined> {
  let result: T | undefined;
  try {
    result = await operation();
    failed = false;
  } catch (error) {
    console.error(error);
    failed = true;
  }
  await refreshTemplates();
  return failed ? undefined : result;
}

/** `undefined` when it was not saved. Not undoable: the template goes to the trash instead. */
export function createTemplate(
  name: string,
  source: PdfSource
): Promise<StoredTemplate | undefined> {
  return attempt(() => library.create(name, source));
}

/**
 * A template made from a pack and the PDF it is for; `undefined` when it was not saved. The
 * refusal of a PDF that is not the pack's is thrown, so that the screen can say why.
 */
export async function createTemplateFromPack(
  pack: TemplatePack,
  source: PdfSource
): Promise<StoredTemplate | undefined> {
  try {
    const made = await library.createFromPack(pack, source);
    failed = false;
    await refreshTemplates();
    return made;
  } catch (error) {
    await refreshTemplates();
    if (error instanceof PackError) throw error;
    console.error(error);
    failed = true;
    return undefined;
  }
}

/** How many zones were left behind, or `undefined` when nothing was saved. */
export function addTemplateVersion(
  id: string,
  source: PdfSource,
  note?: string
): Promise<number | undefined> {
  return attempt(async () => (await library.addVersion(id, source, note)).dropped);
}

/** Saves the zones and variables of a template's latest version; says whether it went through. */
export async function saveTemplateContent(
  id: string,
  number: number,
  content: { readonly zones: readonly Zone[]; readonly variables: readonly Variable[] }
): Promise<boolean> {
  return (await attempt(() => library.saveContent(id, number, content))) !== undefined;
}

export async function renameTemplate(id: string, name: string): Promise<boolean> {
  const done = await attempt(async () => {
    const before = await store.find(id);
    if (!before) throw new Error('The template no longer exists');
    await library.rename(id, name);
    const after = (await store.find(id))?.name ?? name;
    record({
      description: { key: 'history.templateRename', values: { name: after } },
      subject: id,
      undo: () => library.rename(id, before.name).then(refreshTemplates),
      redo: () => library.rename(id, after).then(refreshTemplates)
    });
    return true;
  });
  return done === true;
}

/** To the trash, hence undoable; the PDFs are erased when the deletion is made permanent. */
export function deleteTemplate(id: string): Promise<void> {
  return attempt(async () => {
    const stored = await store.find(id);
    if (!stored) return;
    await deleteToTrash({ kind: TEMPLATE_KIND, label: stored.name, payload: stored });
    if (trashFailed()) throw new Error('The template was not deleted');
  }).then(() => undefined);
}

/** Marks the version a sheet is made on: the editor makes a new one instead of changing it. */
export const lockTemplateVersion = (id: string, number: number): Promise<void> =>
  library.lockVersion(id, number);

/**
 * The template with a latest version that can be edited; `added` when a sheet was made on the
 * last one and a new version was made for the edit.
 */
export async function editableTemplate(
  id: string
): Promise<{ template: StoredTemplate; added: boolean } | undefined> {
  return attempt(() => library.editable(id));
}

/** The bytes of a kept PDF; rejects with a `SheetFileError` when it is gone or no longer itself. */
export const readTemplatePdf = (pdf: PdfRef): Promise<Uint8Array> => library.read(pdf);

// Deleting, undoing and restoring all go through the trash; so does a change of data folder.
afterTrashRefresh(refreshTemplates);
