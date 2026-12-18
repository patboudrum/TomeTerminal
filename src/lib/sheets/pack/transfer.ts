/** Template packs and the file dialogs: what is picked, what is saved. */
import { t } from '$lib/i18n';
import { safeName } from '$lib/storage/file-name';
import { tauriFiles } from '$lib/storage/tauri';
import type { StoredTemplate } from '../template/types';
import { packOf, readPack, writePack, type TemplatePack } from './pack';

const FILTERS = [{ name: 'JSON', extensions: ['json'] }] as const;

/** The pack of a file the player picks; `null` when they give up; throws `PackError` or the system's. */
export async function pickPack(): Promise<TemplatePack | null> {
  const file = await tauriFiles.open(t('sheets.pack.import.title'), FILTERS);
  return file ? readPack(file.contents) : null;
}

/** Saves the latest version of a template as a pack; false when the player gives up. */
export function savePack(template: StoredTemplate): Promise<boolean> {
  return tauriFiles.save(
    t('sheets.pack.export.title'),
    `${safeName(template.name) || t('sheets.pack.file')}.template.json`,
    FILTERS,
    writePack(packOf(template))
  );
}
