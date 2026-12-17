/**
 * The journal being looked at and the entry being written. Kept outside the screen, so that
 * going elsewhere loses nothing.
 */
import { createAutosave, type SaveStatus } from './autosave';
import {
  createEntry,
  deleteEntry,
  readEntries,
  readEntry,
  saveEntry,
  type EntryUpdate
} from './service.svelte';
import type { EntrySummary, EntryText, JournalEntry } from './types';

export type ViewMode = 'write' | 'split' | 'preview';

export type OpenEntry = JournalEntry & { readonly campaignId: string };

let shownCampaign = '';
/** The campaign asked for, which waits while the shown one cannot be saved. */
let wantedCampaign = '';
let entries = $state.raw<readonly EntrySummary[] | null>(null);
let current = $state.raw<OpenEntry | null>(null);
let status = $state<SaveStatus>('saved');
/** Something could not be written, and still is not: stays true while it is tried again. */
let unsaved = $state(false);
/** The last reading, creation or deletion did not go through. */
let failed = $state(false);

export const journalView = $state<{ mode: ViewMode; focus: boolean }>({
  mode: 'write',
  /** Set to have the editor take the focus, once. */
  focus: false
});

export const getEntries = () => entries;
export const getOpenEntry = () => current;
export const getSaveStatus = () => status;
export const isUnsaved = () => unsaved;
export const journalFailed = () => failed;

const autosave = createAutosave<EntryUpdate>(
  async (update) => {
    await saveEntry(update);
    // The list follows, without reading everything again.
    entries =
      entries?.map((entry) =>
        entry.id === update.id ? { ...entry, title: update.title } : entry
      ) ?? null;
  },
  (next) => {
    status = next;
    if (next === 'failed') unsaved = true;
    if (next === 'saved' && unsaved) {
      unsaved = false;
      // What held another campaign back is written.
      if (wantedCampaign !== shownCampaign) void showJournal(wantedCampaign);
    }
  }
);

export function editEntry(text: Partial<EntryText>): void {
  if (!current) return;
  current = { ...current, ...text };
  const { campaignId, id, title, body } = current;
  autosave.change({ campaignId, id, title, body });
}

/** Writes what was typed now. False when it could not be. */
export const flushJournal = (): Promise<boolean> => autosave.flush();

/** One after the other: a slow read must not overtake what was asked after it. */
let queue: Promise<unknown> = Promise.resolve();

function serial(operation: () => Promise<void>): Promise<void> {
  const done = queue.then(async () => {
    try {
      await operation();
    } catch (error) {
      console.error(error);
      failed = true;
    }
  });
  queue = done;
  return done;
}

async function load(campaignId: string, id: string): Promise<void> {
  const entry = await readEntry({ campaignId, id });
  current = entry ? { ...entry, campaignId } : null;
}

/** Shows the journal of a campaign (none for `''`), reading it again. */
async function read(campaignId: string): Promise<void> {
  // What cannot be saved stays on screen, with its campaign.
  if (current && current.campaignId !== campaignId) {
    if (!(await autosave.flush())) return;
    current = null;
  }
  if (shownCampaign !== campaignId) entries = null;
  shownCampaign = campaignId;
  if (!campaignId) return;
  entries = await readEntries(campaignId);
  failed = false;

  const before = current;
  if (!before) {
    if (entries[0]) await load(campaignId, entries[0].id);
  } else if (!autosave.dirty()) {
    const entry = await readEntry(before);
    // Unless something was typed meanwhile.
    if (current === before) current = entry ? { ...entry, campaignId } : null;
  }
}

export function showJournal(campaignId: string): Promise<void> {
  wantedCampaign = campaignId;
  return serial(() => read(campaignId));
}

export function openEntry(id: string): Promise<void> {
  return serial(async () => {
    if (current?.id === id || !(await autosave.flush())) return;
    await load(shownCampaign, id);
    failed = false;
  });
}

/** A new entry of that campaign, opened and ready to be written. */
export function newEntry(campaignId: string): Promise<void> {
  return serial(async () => {
    if (!(await autosave.flush())) return;
    const id = crypto.randomUUID();
    await createEntry({ campaignId, id });
    current = null;
    shownCampaign = wantedCampaign = campaignId;
    entries = await readEntries(campaignId);
    await load(campaignId, id);
    failed = false;
    if (journalView.mode === 'preview') journalView.mode = 'write';
    journalView.focus = true;
  });
}

export function removeEntry(): Promise<void> {
  return serial(async () => {
    const entry = current;
    if (!entry || !(await autosave.flush())) return;
    await deleteEntry(entry);
    current = null;
    await read(entry.campaignId);
  });
}

/** Gives up what could not be saved, and reads the journal as it is on disk. */
export function abandonChanges(): Promise<void> {
  return serial(async () => {
    autosave.discard();
    current = null;
    await read(shownCampaign);
  });
}

/**
 * Before the journal goes to another window, which will write on its own: saves, then forgets,
 * so that nothing stale can overwrite it later. False when it could not save.
 */
export async function releaseJournal(): Promise<boolean> {
  if (!(await autosave.flush())) return false;
  await serial(async () => {
    current = null;
    entries = null;
    shownCampaign = '';
  });
  return true;
}
