/**
 * The journal being looked at and the entry being written. Kept outside the screen, so that
 * going elsewhere loses nothing.
 */
import { getChoices } from '$lib/settings/preferences.svelte';
import { filterByTags, splitTags } from '$lib/tags';
import { createAutosave, type SaveStatus } from './autosave';
import { appendBlock } from './insert';
import {
  createEntry,
  deleteEntry,
  readEntries,
  readEntry,
  saveEntry,
  type EntryUpdate
} from './service.svelte';
import { startOfWriting, type EntryStart } from './templates';
import type { EntryDraft, EntrySummary, JournalEntry } from './types';

export type ViewMode = 'write' | 'split' | 'preview';

export type OpenEntry = Omit<JournalEntry, 'tags'> & EntryDraft & { readonly campaignId: string };

/** As typed stays as typed, as long as it says the same: a comma being written is not removed. */
function opened(entry: JournalEntry, campaignId: string, typed?: string): OpenEntry {
  const same =
    typed !== undefined && JSON.stringify(splitTags(typed)) === JSON.stringify(entry.tags);
  return { ...entry, campaignId, tags: same ? typed : entry.tags.join(', ') };
}

/** The entries the tag filter lets through. */
const matching = () => filterByTags(entries ?? [], getChoices().journalTags ?? []);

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

export const journalView = $state<{
  mode: ViewMode;
  /** Set to have the editor take the focus, once. */
  focus: boolean;
  /** Where the cursor then goes, when it matters. */
  cursor?: number;
  /** What is searched for, kept when the journal is left. */
  query: string;
}>({ mode: 'write', focus: false, query: '' });

export const getEntries = () => entries;
export const getOpenEntry = () => current;
export const getSaveStatus = () => status;
export const isUnsaved = () => unsaved;
export const journalFailed = () => failed;

const autosave = createAutosave<EntryUpdate>(
  async (update) => {
    await saveEntry(update);
    // The list follows, without reading everything again.
    const { id, title, storyId } = update;
    const tags = splitTags(update.tags);
    entries =
      entries?.map((entry) => (entry.id === id ? { ...entry, title, storyId, tags } : entry)) ??
      null;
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

export function editEntry(changes: Partial<EntryDraft>): void {
  if (!current) return;
  const keys = Object.keys(changes) as (keyof EntryDraft)[];
  // The editor reports what was put into it from here: nothing to save twice.
  if (keys.every((key) => changes[key] === current![key])) return;
  current = { ...current, ...changes };
  const { campaignId, id, title, body, storyId, tags } = current;
  autosave.change({ campaignId, id, title, body, storyId, tags });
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
  current = entry ? opened(entry, campaignId) : null;
}

/** Shows the journal of a campaign (none for `''`), reading it again. */
async function read(campaignId: string): Promise<void> {
  // What cannot be saved stays on screen, with its campaign.
  if (current && current.campaignId !== campaignId) {
    if (!(await autosave.flush())) return;
    current = null;
  }
  if (shownCampaign !== campaignId) {
    entries = null;
    // A search belongs to the journal it was made in.
    if (shownCampaign) journalView.query = '';
  }
  shownCampaign = campaignId;
  if (!campaignId) return;
  entries = await readEntries(campaignId);
  failed = false;

  const before = current;
  if (!before) {
    const first = matching()[0];
    if (first) await load(campaignId, first.id);
  } else if (!autosave.dirty()) {
    const entry = await readEntry(before);
    // Unless something was typed meanwhile.
    if (current === before) current = entry ? opened(entry, campaignId, before.tags) : null;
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
export function newEntry(campaignId: string, start?: EntryStart): Promise<void> {
  return serial(async () => {
    if (!(await autosave.flush())) return;
    const id = crypto.randomUUID();
    await createEntry({ campaignId, id, ...start });
    // The new entry must be in the list.
    journalView.query = '';
    current = null;
    shownCampaign = wantedCampaign = campaignId;
    entries = await readEntries(campaignId);
    await load(campaignId, id);
    failed = false;
    if (journalView.mode === 'preview') journalView.mode = 'write';
    journalView.cursor = start && startOfWriting(start.body);
    journalView.focus = true;
  });
}

/** After a change of the filter: an entry it leaves out does not stay on screen. */
export function followFilter(): Promise<void> {
  return serial(async () => {
    const shown = matching();
    if (current && shown.some((entry) => entry.id === current?.id)) return;
    if (!(await autosave.flush())) return;
    current = null;
    if (shown[0]) await load(shownCampaign, shown[0].id);
  });
}

/**
 * Adds a block at the end of the entry open in the journal of that campaign, else of its latest,
 * else of a new one. What it was added to, or `null` when it could not be.
 */
export function appendToJournal(campaignId: string, block: string): Promise<OpenEntry | null> {
  let written: OpenEntry | null = null;
  return serial(async () => {
    if (!(await autosave.flush())) return;
    const open = current?.campaignId === campaignId ? current : null;
    // As it is on disk now: it may have been deleted or changed since it was read.
    entries = await readEntries(campaignId);
    shownCampaign = wantedCampaign = campaignId;
    let id = entries.find((entry) => entry.id === open?.id)?.id ?? entries[0]?.id;
    if (!id) {
      id = crypto.randomUUID();
      await createEntry({ campaignId, id });
      entries = await readEntries(campaignId);
    }
    const entry = await readEntry({ campaignId, id });
    if (!entry) return;
    current = opened(entry, campaignId, open?.id === id ? open.tags : undefined);
    editEntry({ body: appendBlock(current.body, block) });
    if (await autosave.flush()) written = current;
    failed = false;
  }).then(() => written);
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
