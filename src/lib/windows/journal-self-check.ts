/** Smoke test only: the journal in the real webview, under the real CSP, in both windows. */
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { invoke } from '@tauri-apps/api/core';
import { editElementDraft, newElementDraft } from '$lib/campaigns/draft';
import { duplicateCampaign } from '$lib/campaigns/archive-service.svelte';
import { saveElement } from '$lib/campaigns/element-service.svelte';
import { getCampaigns } from '$lib/campaigns/service.svelte';
import { showInCampaigns } from '$lib/campaigns/ui/navigate';
import { getHistory } from '$lib/dice/history/service.svelte';
import { roll } from '$lib/dice/ui/roller.svelte';
import { toMarkdown } from '$lib/journal/export/document';
import { toHtml } from '$lib/journal/export/html';
import { gatherJournal, preparePrint } from '$lib/journal/export/run';
import { findEntries, readEntries, readEntry } from '$lib/journal/service.svelte';
import {
  getOpenEntry,
  journalView,
  newEntry,
  releaseJournal,
  removeEntry
} from '$lib/journal/session.svelte';
import { undo } from '$lib/history/undo.svelte';
import { choose } from '$lib/settings/preferences.svelte';
import { getEntries as getTrash, purgeFromTrash } from '$lib/trash/service.svelte';
import { getModule } from '$lib/shell/modules';
import { callMain } from './client';
import { attachModule, detachModule } from './detached.svelte';
import { smokeCallReceived } from './host';
import { until } from './until';

const TYPED = '## Night\n\n**one**';
const LINKED = 'Guild of ash';
const LAST_WORDS = '\ntyped just before closing';

/** As the player would: the value, then the event the screen listens to. */
function enter(selector: string, value: string, event: 'input' | 'change'): void {
  const field = document.querySelector<HTMLInputElement | HTMLSelectElement>(selector);
  if (!field) throw new Error(`window self-check: the journal has no ${selector}`);
  field.value = value;
  field.dispatchEvent(new Event(event, { bubbles: true }));
}

async function editor() {
  const element = () => document.querySelector<HTMLElement>('main .cm-editor');
  await until(() => element() !== null, 'the journal has no editor');
  const { EditorView } = await import('@codemirror/view');
  return EditorView.findFromDOM(element()!)!;
}

const placeOf = (campaignId: string) =>
  getCampaigns()
    ?.find((item) => item.id === campaignId)
    ?.elements.find((element) => element.kind === 'location');

const hasFocus = (name: string) =>
  document.activeElement?.matches('main li') === true &&
  document.activeElement.textContent?.includes(name) === true;

/**
 * `[[`: completion under the real CSP, the button of the preview, a renamed element and the way
 * to it. The entry is left as it was.
 */
async function checkLinks(campaignId: string, body: () => Promise<string | undefined>) {
  // Its own element: a name other elements bear would lead to them once it is renamed.
  const name = LINKED;
  await saveElement({ ...newElementDraft(campaignId, 'faction'), name });
  const element = () =>
    getCampaigns()
      ?.find((item) => item.id === campaignId)
      ?.elements.find((item) => item.kind === 'faction');
  await until(() => element() !== undefined, 'the element to link to was not saved');
  const elementId = element()!.id;
  const view = await editor();
  view.focus();
  const end = view.state.doc.length;
  const type = (from: number, insert: string) =>
    view.dispatch({
      changes: { from, insert },
      selection: { anchor: from + insert.length },
      userEvent: 'input.type'
    });
  type(end, '\n[[');
  type(end + 3, name.slice(0, 3));
  await until(
    () => document.querySelector('main .cm-tooltip-autocomplete li') !== null,
    'the editor offers no element'
  );
  const { acceptCompletion } = await import('@codemirror/autocomplete');
  await until(() => acceptCompletion(view), 'the element offered cannot be taken');
  if (view.state.doc.toString() !== `${TYPED}\n[[${name}]]`) {
    throw new Error('window self-check: the completion did not write the link');
  }

  const link = () =>
    document.querySelector<HTMLElement>(`main .preview button[data-element="${elementId}"]`);
  await until(() => link() !== null, 'the preview does not link to the element');
  // Renamed, what was written before still leads to it.
  const draft = editElementDraft(campaignId, element()!);
  await saveElement({ ...draft, name: 'renamed' });
  await until(() => link()?.title.includes('renamed') === true, 'the link was lost with the name');
  await undo();
  await until(() => element()?.name === name, 'the renaming was not undone');

  link()!.click();
  await until(() => hasFocus(name), 'the link did not lead to the element');
  await goto(resolve(getModule('play').path));
  const again = await editor();
  again.dispatch({ changes: { from: TYPED.length, to: again.state.doc.length } });
  await untilRead(body, (text) => text === TYPED, 'the link was not removed');
}

const click = (selector: string) => {
  const element = document.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`window self-check: nothing to press at ${selector}`);
  element.click();
};

/**
 * A roll sent from the dice screen, then inserted from the journal: both can be undone in the
 * editor, which leaves the entry as it was.
 */
async function checkResults(body: () => Promise<string | undefined>) {
  const { undo: undoTyping } = await import('@codemirror/commands');
  await goto(resolve(getModule('dice').path));
  roll('2d4');
  await until(
    () => getHistory()?.rolls.some((entry) => entry.input === '2d4'),
    'the roll was not recorded'
  );
  await until(() => document.querySelector('main .send button') !== null, 'no way to the journal');
  click('main .send button');
  await untilRead(body, (text) => text?.includes('2d4 = ') === true, 'the roll was not added');

  const view = async () => {
    await goto(resolve(getModule('play').path));
    const found = await editor();
    await until(() => found.state.doc.toString().includes('2d4'), 'the editor lacks the roll');
    return found;
  };
  // Diagnostic for a failure seen only on the Windows runner: says what the check saw.
  const { undoDepth } = await import('@codemirror/commands');
  const shown = await view();
  const before = `depth ${undoDepth(shown.state)}, doc ${JSON.stringify(shown.state.doc.toString())}`;
  const undone = undoTyping(shown);
  try {
    await untilRead(body, (text) => text === TYPED, 'the added roll was not undone');
  } catch {
    const now = await editor();
    throw new Error(
      `window self-check: the added roll was not undone [before: ${before}; ` +
        `undo ${undone}; same editor ${now === shown}; still connected ${shown.dom.isConnected}; ` +
        `depth ${undoDepth(now.state)}; doc ${JSON.stringify(now.state.doc.toString())}; ` +
        `stored ${JSON.stringify(await body())}]`
    );
  }

  const again = await editor();
  click('main .picker > button');
  await until(() => document.querySelector('main .picker li') !== null, 'no result to insert');
  click('main .picker li button');
  await until(() => again.state.doc.toString().includes('2d4'), 'the result was not inserted');
  undoTyping(again);
  await untilRead(body, (text) => text === TYPED, 'the inserted roll was not undone');
}

/**
 * The full-text index through the real SQLite, in the campaign and in a copy of it, then an
 * entry started from a template. The journal is left as it was.
 */
async function checkSearch(campaignId: string, id: string) {
  const search = (query: string) => enter('main .search input', query, 'input');
  search('nigh');
  await until(
    () => document.querySelector('main .item mark')?.textContent === 'Night',
    'the search found nothing'
  );
  search('absent');
  await until(
    () => document.querySelector('main .entries .item') === null,
    'the search kept what does not match'
  );
  // Copied and compacted without its index, then given one of its own.
  const copyId = crypto.randomUUID();
  await duplicateCampaign({ id: campaignId, copyId, name: 'search copy', mode: 'full' });
  if ((await findEntries(copyId, 'night')).size !== 1) {
    throw new Error('window self-check: the copy of the campaign cannot be searched');
  }
  // Undone, then gone from the trash, which the checks that follow count.
  await undo();
  const trashed = () => getTrash()?.find((item) => item.label === 'search copy');
  await until(() => trashed() !== undefined, 'the copy was not undone');
  await purgeFromTrash(trashed()!.id);

  click('main .templates > button');
  await until(() => document.querySelector('main .templates li') !== null, 'no template offered');
  click('main .templates li:last-child button');
  await until(() => getOpenEntry()?.id !== id, 'the template made no entry');
  const view = await editor();
  await until(
    () => view.state.doc.toString().startsWith('## ') && view.state.selection.main.head > 0,
    'the template did not fill the entry'
  );
  if (view.state.doc.lineAt(view.state.selection.main.head).number !== 2 || journalView.query) {
    throw new Error('window self-check: the new entry is not ready to be written');
  }
  await removeEntry();
  await until(() => getOpenEntry()?.id === id, 'the entry made was not deleted');
}

/**
 * The document made from the real database, its page to print under the real CSP, and the panel
 * that asks for them. No dialog is opened: none could be closed.
 */
async function checkExport(campaignId: string, id: string) {
  const campaign = getCampaigns()!.find((item) => item.id === campaignId)!;
  const journal = await gatherJournal(campaign, new Set([id]));
  if (
    !toMarkdown(journal).includes('##### Night') ||
    !toHtml(journal).includes('.journal-export h1')
  ) {
    throw new Error('window self-check: the exported document is not what was written');
  }
  const remove = preparePrint(journal);
  const page = document.querySelector<HTMLElement>('body > .journal-print')!;
  // Out of sight on screen: its style sheet applies.
  if (
    getComputedStyle(page).display !== 'none' ||
    page.querySelector('h5')?.textContent !== 'Night'
  ) {
    throw new Error('window self-check: the page to print is not ready');
  }
  remove();
  click('main .export > button');
  await until(
    () => document.querySelector('main .export .formats button:not(:disabled)') !== null,
    'the journal offers no export'
  );
}

/** In the main window, which leaves the journal for another screen when done. */
export async function runJournalSelfCheck(campaignId: string): Promise<void> {
  await goto(resolve(getModule('play').path));
  await newEntry(campaignId);
  const view = await editor();
  // The editor writes its own style sheet: without it, it is unusable.
  if (getComputedStyle(view.scrollDOM).display !== 'flex') {
    throw new Error('window self-check: the styles of the editor are blocked');
  }
  const { id, storyId } = getOpenEntry()!;
  const sceneId = getCampaigns()?.find((item) => item.id === campaignId)?.currentSceneId;
  if (!sceneId || storyId !== sceneId) {
    throw new Error('window self-check: the entry does not belong to the scene being played');
  }
  const body = async () => (await readEntry({ campaignId, id }))?.body;
  const filing = async () => {
    const entry = await readEntry({ campaignId, id });
    return entry && `${entry.storyId}|${entry.tags.join()}`;
  };
  view.focus();
  view.dispatch({ changes: { from: 0, insert: TYPED } });
  await untilRead(body, (text) => text === TYPED, 'what was typed was not saved by itself');
  // Still the same editor, with the focus: typing must not rebuild it.
  if (!view.dom.isConnected || document.activeElement !== view.contentDOM) {
    throw new Error('window self-check: the editor did not survive what was typed');
  }

  journalView.mode = 'split';
  await until(
    () => document.querySelector('main .preview h2')?.textContent === 'Night',
    'the preview does not show the entry'
  );

  enter('main .tags input', 'dream, ', 'input');
  enter('main .place select', '', 'change');
  await untilRead(filing, (text) => text === '|dream', 'the tag and the place were not saved');
  enter('main .place select', sceneId, 'change');
  const filed = `${sceneId}|dream`;
  await untilRead(filing, (text) => text === filed, 'the entry did not go back to its scene');
  if (document.querySelector<HTMLInputElement>('main .tags input')!.value !== 'dream, ') {
    throw new Error('window self-check: the tags being typed were rewritten');
  }
  await choose({ journalTimeline: true });
  await until(
    () => document.querySelector('main .entries h2')?.textContent?.includes('›') === true,
    'the timeline does not name the scene'
  );
  await choose({ journalTimeline: undefined });

  await removeEntry();
  if ((await readEntries(campaignId)).length !== 0) {
    throw new Error('window self-check: the entry was not deleted');
  }
  await undo();
  await untilRead(body, (text) => text === TYPED, 'the deleted entry did not come back');
  await untilRead(filing, (text) => text === filed, 'it came back without its place or tag');
  await checkLinks(campaignId, body);
  await checkResults(body);
  await goto(resolve(getModule('play').path));
  await checkSearch(campaignId, id);
  await checkExport(campaignId, id);

  // Typed in the other window and closed at once: only closing can have saved it.
  await goto(resolve('/'));
  if (!(await releaseJournal())) throw new Error('window self-check: the journal was not saved');
  const reported = smokeCallReceived();
  await detachModule('play', 'smoke test');
  await reported;
  // A link followed in the journal window leads here.
  await until(() => hasFocus(placeOf(campaignId)!.name), 'the journal window showed no element');
  await goto(resolve('/'));
  if (!(await attachModule('play'))) {
    throw new Error('window self-check: the journal window did not close');
  }
  if ((await body()) !== TYPED + LAST_WORDS) {
    throw new Error('window self-check: closing lost what was being typed');
  }
}

/** In the detached journal window. */
export async function typeAndReport(): Promise<void> {
  if (!(await invoke<boolean>('is_smoke_test'))) return;
  await until(() => getOpenEntry()?.body === TYPED, 'the journal window has no entry');
  const { campaignId, id } = getOpenEntry()!;
  // Made and deleted from here: the main window does both, this one reads the result.
  await newEntry(campaignId, { title: 'Summary', body: '## What happened\n\n' });
  if ((await readEntries(campaignId)).length !== 2) {
    throw new Error('window self-check: the journal window could not add an entry');
  }
  if (getOpenEntry()?.body !== '## What happened\n\n') {
    throw new Error('window self-check: the template did not reach the main window');
  }
  // The journal window reads the index itself.
  if (!(await findEntries(campaignId, 'night')).has(id)) {
    throw new Error('window self-check: the journal window cannot search');
  }
  const campaign = getCampaigns()!.find((item) => item.id === campaignId)!;
  if (!toMarkdown(await gatherJournal(campaign, new Set([id]))).includes('##### Night')) {
    throw new Error('window self-check: the journal window cannot export');
  }
  // The scene is read by the main window, which makes the entry.
  if (!getOpenEntry()?.storyId) {
    throw new Error('window self-check: the entry of the journal window has no scene');
  }
  await removeEntry();
  await until(() => getOpenEntry()?.id === id, 'the journal window could not delete an entry');
  const view = await editor();
  await until(() => view.state.doc.toString() === TYPED, 'the editor does not show the entry');
  // Sent as another window would: the main one passes it on to this one.
  await callMain('journal.append', { campaignId, block: '> routed' });
  await until(() => view.state.doc.toString().includes('> routed'), 'nothing came to the journal');
  const { undo: undoTyping } = await import('@codemirror/commands');
  undoTyping(view);
  await until(() => view.state.doc.toString() === TYPED, 'what came was not undone');
  const elementId = placeOf(campaignId)!.id;
  await showInCampaigns({ view: 'elements', campaignId, kind: 'location', elementId });
  view.dispatch({ changes: { from: view.state.doc.length, insert: LAST_WORDS } });
  await callMain('smoke');
}

async function untilRead(
  read: () => Promise<string | undefined>,
  expected: (text: string | undefined) => boolean,
  failure: string
): Promise<void> {
  let done = false;
  for (let attempt = 0; attempt < 40 && !done; attempt++) {
    done = expected(await read());
    if (!done) await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!done) throw new Error(`window self-check: ${failure}`);
}
