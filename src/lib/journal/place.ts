/** Where in the story of its campaign a journal entry is, and the journal read in order. */
import type { StoryNode } from '$lib/campaigns/types';
import type { EntrySummary } from './types';

export interface Place {
  /** Of a scenario, a session or a scene. */
  readonly id: string;
  /** From the scenario down to it. */
  readonly names: readonly string[];
}

/** Every item of a story, in reading order. */
export function storyPlaces(nodes: readonly StoryNode[], above: readonly string[] = []): Place[] {
  return nodes.flatMap((node) => {
    const names = [...above, node.name];
    return [{ id: node.id, names }, ...storyPlaces(node.children, names)];
  });
}

export const placeName = (place: Place): string => place.names.join(' › ');

/** What entries of nowhere to be found are listed under. */
export const GONE = 'gone';

export interface Chapter<Entry extends EntrySummary = EntrySummary> {
  /** A place, `''` for the campaign itself, or `GONE`. */
  readonly storyId: string;
  readonly entries: readonly Entry[];
}

/**
 * Oldest first, cut each time the place changes: the order of play is kept, even when it goes
 * back to an earlier scene. `entries` come newest first.
 */
export function timeline<Entry extends EntrySummary>(
  entries: readonly Entry[],
  places: readonly Place[]
): readonly Chapter<Entry>[] {
  const known = new Set(['', ...places.map((place) => place.id)]);
  const chapters: { storyId: string; entries: Entry[] }[] = [];
  for (const entry of [...entries].reverse()) {
    const storyId = known.has(entry.storyId) ? entry.storyId : GONE;
    const last = chapters.at(-1);
    if (last?.storyId === storyId) last.entries.push(entry);
    else chapters.push({ storyId, entries: [entry] });
  }
  return chapters;
}
