/** The journal entries as the interface reads and changes them. The main window writes. */
import { timestamp } from '$lib/campaigns/archive';
import { getCampaigns, toTrash } from '$lib/campaigns/service.svelte';
import { currentScene } from '$lib/campaigns/story';
import { campaignStore } from '$lib/campaigns/tauri';
import { record } from '$lib/history/undo.svelte';
import { formatDate, t } from '$lib/i18n';
import type { Database } from '$lib/storage/database';
import { tauriCampaignFolders, tauriDatabase } from '$lib/storage/tauri';
import { splitTags } from '$lib/tags';
import { afterTrashRefresh, discard, recover } from '$lib/trash/service.svelte';
import { callMain, isDetached } from '$lib/windows/client';
import { dateOf, entryName } from './name';
import { searchEntries } from './search';
import {
  findEntry,
  insertEntry,
  JOURNAL_KIND,
  listEntries,
  listFullEntries,
  updateEntry
} from './store';
import type { EntryStart } from './templates';
import type { EntryDraft, JournalEntry } from './types';

export interface EntryRef {
  readonly campaignId: string;
  readonly id: string;
}

export type EntryUpdate = EntryRef & EntryDraft;

/** An entry to make, empty or started from a template. */
export type NewEntry = EntryRef & Partial<EntryStart>;

/** Grows when entries may have appeared or gone: whoever shows them reads them again. */
let revision = $state(0);

export function getJournalRevision(): number {
  return revision;
}

/** In a detached window. */
export function mirrorJournal(next: number): void {
  revision = next;
}

/** A detached window reads by itself; only the main one brings a database up to date. */
async function database(campaignId: string): Promise<Database> {
  if (!isDetached()) return campaignStore.open(campaignId);
  // Never creates: a campaign erased for good must not come back as an empty folder.
  if (!(await tauriCampaignFolders.list()).includes(campaignId)) {
    throw new Error(`No such campaign: ${campaignId}`);
  }
  return tauriDatabase(campaignId);
}

export const readEntries = async (campaignId: string) => listEntries(await database(campaignId));

export const readAllEntries = async (campaignId: string) =>
  listFullEntries(await database(campaignId));

export const readEntry = async ({ campaignId, id }: EntryRef) =>
  findEntry(await database(campaignId), id);

export const findEntries = async (campaignId: string, query: string) =>
  searchEntries(await database(campaignId), query);

const label = (entry: Pick<JournalEntry, 'title' | 'createdAt'>) =>
  entryName(entry, (createdAt) => t('journal.untitled', { date: formatDate(dateOf(createdAt)) }));

const deletionOf = (campaign: string, entry: JournalEntry) => ({
  kind: JOURNAL_KIND,
  label: label(entry),
  payload: entry,
  campaign
});

/** An entry belonging to the scene being played if any. Undoable. Rejects when it was not made. */
export async function createEntry(made: NewEntry): Promise<void> {
  if (isDetached()) return callMain('journal.create', made);
  const { campaignId, id, title = '', body = '' } = made;
  const ref = { campaignId, id };
  const now = timestamp();
  const campaign = getCampaigns()?.find((item) => item.id === campaignId);
  const storyId = currentScene(campaign)?.scene.id ?? '';
  const entry = { id, title, body, storyId, tags: [], createdAt: now, updatedAt: now };
  await (await database(campaignId)).batch([insertEntry(entry)]);

  // Undoing puts it in the trash, where what was written into it can still be found.
  let trashed: string | undefined;
  record({
    description: { key: 'history.journalAdd', values: { name: label(entry) } },
    subject: id,
    scope: campaignId,
    undo: async () => {
      const current = await readEntry(ref);
      if (current) trashed = await discard(deletionOf(campaignId, current), trashed);
    },
    redo: async () => {
      if (trashed && !(await readEntry(ref))) await recover(trashed, campaignId);
    }
  });
}

/** Not recorded for undo: the editor has its own. Rejects when it was not written. */
export async function saveEntry(update: EntryUpdate): Promise<void> {
  if (isDetached()) return callMain('journal.save', update);
  const { campaignId, id, title, body, storyId, tags } = update;
  const text = { title, body, storyId, tags: splitTags(tags) };
  await updateEntry(await database(campaignId), id, text, timestamp());
}

/** To the trash of the campaign, hence undoable. */
export async function deleteEntry(ref: EntryRef): Promise<void> {
  if (isDetached()) return callMain('journal.delete', ref);
  const entry = await readEntry(ref);
  if (entry) await toTrash(deletionOf(ref.campaignId, entry));
}

// Deleting, undoing and restoring all go through the trash; so does a change of data folder.
afterTrashRefresh(() => revision++);
