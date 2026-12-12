/** Goes between the screen and the files the player picks. */
import { getLocale, t } from '$lib/i18n';
import { tauriFiles } from '$lib/storage/tauri';
import { readTables } from '../exchange/read';
import type { Format } from '../exchange/types';
import { fileName, writeTables } from '../exchange/write';
import type { StoredTable } from '../library/draft';
import { importMessage } from './present';
import { openTransfer, screen } from './screen.svelte';

const EXTENSIONS = ['json', 'csv', 'tsv', 'md', 'markdown', 'txt'];

export const FORMAT_NAMES: Readonly<Record<Format, string>> = {
  json: 'JSON',
  md: 'Markdown',
  csv: 'CSV'
};

/** Asks for a file and shows what importing it would do. */
export async function pickImport(): Promise<void> {
  screen.status = null;
  try {
    const file = await tauriFiles.open(t('tables.import.title'), [
      { name: t('tables.import.files'), extensions: EXTENSIONS }
    ]);
    if (!file) return;
    openTransfer({
      kind: 'import',
      fileName: file.name,
      read: readTables(file.name, file.contents),
      folder: '',
      tags: '',
      conflict: 'copy'
    });
  } catch (error) {
    console.error(error);
    screen.status = importMessage(error);
  }
}

/** False when the player gives up; throws when the file cannot be written. */
export function saveExport(
  format: Format,
  tables: readonly StoredTable[],
  /** Name of the single table asked for, when there is one. */
  name: string | undefined
): Promise<boolean> {
  const contents = writeTables({
    format,
    tables,
    locale: getLocale(),
    headers: { weight: t('tables.weight'), result: t('tables.result') }
  });
  return tauriFiles.save(
    t('tables.export.title'),
    fileName(name ?? t('module.tables'), format),
    [{ name: FORMAT_NAMES[format], extensions: [format] }],
    contents
  );
}
