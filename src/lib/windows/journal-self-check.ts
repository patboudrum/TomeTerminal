/** Smoke test only: the journal in the real webview, under the real CSP, in both windows. */
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { invoke } from '@tauri-apps/api/core';
import { getCampaigns } from '$lib/campaigns/service.svelte';
import { readEntries, readEntry } from '$lib/journal/service.svelte';
import {
  getOpenEntry,
  journalView,
  newEntry,
  releaseJournal,
  removeEntry
} from '$lib/journal/session.svelte';
import { undo } from '$lib/history/undo.svelte';
import { choose } from '$lib/settings/preferences.svelte';
import { getModule } from '$lib/shell/modules';
import { callMain } from './client';
import { attachModule, detachModule } from './detached.svelte';
import { smokeCallReceived } from './host';
import { until } from './until';

const TYPED = '## Night\n\n**one**';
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

  // Typed in the other window and closed at once: only closing can have saved it.
  await goto(resolve('/'));
  if (!(await releaseJournal())) throw new Error('window self-check: the journal was not saved');
  const reported = smokeCallReceived();
  await detachModule('play', 'smoke test');
  await reported;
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
  await newEntry(campaignId);
  if ((await readEntries(campaignId)).length !== 2) {
    throw new Error('window self-check: the journal window could not add an entry');
  }
  // The scene is read by the main window, which makes the entry.
  if (!getOpenEntry()?.storyId) {
    throw new Error('window self-check: the entry of the journal window has no scene');
  }
  await removeEntry();
  await until(() => getOpenEntry()?.id === id, 'the journal window could not delete an entry');
  const view = await editor();
  await until(() => view.state.doc.toString() === TYPED, 'the editor does not show the entry');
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
