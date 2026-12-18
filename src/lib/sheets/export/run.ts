/** Exporting a sheet from the screen: what is read, and where the PDF is written. */
import { t, type MessageKey } from '$lib/i18n';
import { safeName } from '$lib/storage/file-name';
import { tauriFiles } from '$lib/storage/tauri';
import { readSheet } from '../play/service.svelte';
import { SheetFileError } from '../template/library';
import { readTemplatePdf } from '../template/service.svelte';
import type { StoredTemplate } from '../template/types';
import { ExportError } from './errors';
import { flattenSheet } from './flatten';

/** Where the font that writes the values is served from (a file of the application). */
const FONT_URL = '/fonts/NotoSans-Regular.ttf';

export type ExportOutcome =
  | { readonly status: 'saved'; readonly clipped: number; readonly unsupported: number }
  /** The player gave up the file dialog. */
  | { readonly status: 'cancelled' }
  | {
      readonly status: 'failed';
      readonly reason:
        'mismatch' | 'encrypted' | 'unreadable' | 'font' | 'missing' | 'corrupted' | 'other';
    };

async function loadFont(): Promise<Uint8Array> {
  const response = await fetch(FONT_URL);
  if (!response.ok) throw new Error(`font: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * Writes the sheet, as it is in the base, on the pages of its PDF and saves the result where the
 * player says. Anything typed and not yet saved is to be flushed by the caller first.
 */
export async function exportSheetPdf(
  campaignId: string,
  sheetId: string,
  template: StoredTemplate
): Promise<ExportOutcome> {
  try {
    const sheet = await readSheet(campaignId, sheetId);
    const version = template.versions.find((item) => item.number === sheet?.templateVersion);
    if (!sheet || !version) return { status: 'failed', reason: 'other' };
    const source = await readTemplatePdf(version.pdf);
    const font = await loadFont().catch((error: unknown) => {
      console.error(error);
      return undefined;
    });
    if (!font) return { status: 'failed', reason: 'font' };
    const flat = await flattenSheet(source, version, sheet.values, font);
    const saved = await tauriFiles.savePdf(
      t('sheets.export.dialog'),
      `${safeName(sheet.name) || t('sheets.export.file')}.pdf`,
      flat.bytes
    );
    return saved
      ? { status: 'saved', clipped: flat.clipped, unsupported: flat.unsupported }
      : { status: 'cancelled' };
  } catch (error) {
    console.error(error);
    if (error instanceof SheetFileError) return { status: 'failed', reason: error.reason };
    if (error instanceof ExportError) return { status: 'failed', reason: error.reason };
    return { status: 'failed', reason: 'other' };
  }
}

type Message = { key: MessageKey; values?: Record<string, string | number> } | undefined;

const WHY: Readonly<Record<Extract<ExportOutcome, { status: 'failed' }>['reason'], MessageKey>> = {
  mismatch: 'sheets.export.error.mismatch',
  encrypted: 'sheets.export.error.encrypted',
  unreadable: 'sheets.export.error.unreadable',
  font: 'sheets.export.error.font',
  missing: 'sheets.export.error.missing',
  corrupted: 'sheets.export.error.corrupted',
  other: 'sheets.export.error.other'
};

/** What to tell the player of an export; nothing when they gave up. */
export function exportMessage(outcome: ExportOutcome, name: string): Message {
  if (outcome.status === 'cancelled') return undefined;
  if (outcome.status === 'failed') return { key: WHY[outcome.reason] };
  if (outcome.clipped > 0) {
    return { key: 'sheets.export.clipped', values: { name, count: outcome.clipped } };
  }
  if (outcome.unsupported > 0) {
    return { key: 'sheets.export.unsupported', values: { name, count: outcome.unsupported } };
  }
  return { key: 'sheets.export.done', values: { name } };
}
