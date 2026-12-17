/** Exporting from the screen: what is read, where it is written. */
import type { LoadedCampaign } from '$lib/campaigns/types';
import { formatDate, getLocale, t } from '$lib/i18n';
import { safeName } from '$lib/storage/file-name';
import { tauriFiles } from '$lib/storage/tauri';
import { dateOf, entryName } from '../name';
import { storyPlaces } from '../place';
import { readAllEntries } from '../service.svelte';
import { flushJournal } from '../session.svelte';
import { journalDocument, toMarkdown, type JournalDocument } from './document';
import './export.css';
import { toHtml, toHtmlBody } from './html';

const date = (iso: string) => formatDate(dateOf(iso), { dateStyle: 'long', timeStyle: 'short' });

/** Those entries of a campaign as a document, as they are written now. */
export async function gatherJournal(
  campaign: LoadedCampaign,
  ids: ReadonlySet<string>
): Promise<JournalDocument> {
  if (!(await flushJournal())) throw new Error('The open entry could not be saved');
  const entries = (await readAllEntries(campaign.id)).filter((entry) => ids.has(entry.id));
  return journalDocument(entries, storyPlaces(campaign.scenarios), {
    title: t('journal.export.title', { campaign: campaign.name }),
    language: getLocale(),
    campaign: t('journal.place.campaign'),
    gone: t('journal.place.gone'),
    name: (entry) =>
      entryName(entry, (createdAt) => t('journal.untitled', { date: date(createdAt) })),
    date
  });
}

const FORMATS = {
  markdown: { name: 'Markdown', extension: 'md', write: toMarkdown },
  html: { name: 'HTML', extension: 'html', write: toHtml }
} as const;

export type FileFormat = keyof typeof FORMATS;

/** False when the player gives up. `name` is that of the file, without its extension. */
export function saveJournal(
  format: FileFormat,
  journal: JournalDocument,
  name: string
): Promise<boolean> {
  const { name: filter, extension, write } = FORMATS[format];
  return tauriFiles.save(
    t('journal.export.dialog'),
    `${safeName(name) || 'journal'}.${extension}`,
    [{ name: filter, extensions: [extension] }],
    write(journal)
  );
}

/**
 * Puts the document where only printing sees it, in place of the application. Returns what takes
 * it away again, not before the print dialog is done with it.
 */
export function preparePrint(journal: JournalDocument): () => void {
  document.querySelector('.journal-print')?.remove();
  const page = document.createElement('div');
  page.className = 'journal-print journal-export';
  page.lang = journal.language;
  // Every text in it was escaped, and raw HTML is not interpreted.
  page.innerHTML = toHtmlBody(journal);
  document.body.append(page);
  return () => page.remove();
}
