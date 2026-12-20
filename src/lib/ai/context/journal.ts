import type { EntrySummary } from '$lib/journal/types';
import { JOURNAL_PIECES } from './pieces';

/**
 * The entries worth offering: those of the scene being played first, then the latest ones.
 * `entries` come newest first, as the journal lists them.
 */
export function pickEntries(
  entries: readonly EntrySummary[],
  sceneId: string,
  max = JOURNAL_PIECES
): EntrySummary[] {
  const ofScene = sceneId === '' ? [] : entries.filter((entry) => entry.storyId === sceneId);
  const rest = entries.filter((entry) => !ofScene.includes(entry));
  return [...ofScene, ...rest].slice(0, max);
}
