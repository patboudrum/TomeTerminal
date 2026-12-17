/**
 * Adds a result to the journal from anywhere: the journal is in one window, which alone writes
 * what is in its editor (ADR-041).
 */
import { emitTo } from '@tauri-apps/api/event';
import { formatNumber, t } from '$lib/i18n';
import { callMain, isDetached, ownModule } from '$lib/windows/client';
import { getDetached } from '$lib/windows/detached.svelte';
import { detachedLabel } from '$lib/windows/label';
import { SHOW_EVENT } from '$lib/windows/protocol';
import type { Say } from './results';
import { appendToJournal, type OpenEntry } from './session.svelte';

export const say: Say = { t, number: formatNumber };

/** The entry written into, when this window knows it; `elsewhere` when another one writes it. */
export type Sent = OpenEntry | 'elsewhere' | null;

/** `null` when it could not be added. */
export async function sendToJournal(campaignId: string, block: string): Promise<Sent> {
  const addition = { campaignId, block };
  try {
    if (isDetached() && ownModule !== 'play') {
      await callMain('journal.append', addition);
      return 'elsewhere';
    }
    if (!isDetached() && getDetached().includes('play')) {
      await emitTo(detachedLabel('play'), SHOW_EVENT, { append: addition });
      return 'elsewhere';
    }
    return await appendToJournal(campaignId, block);
  } catch (error) {
    console.error(error);
    return null;
  }
}
