import { describe, expect, it } from 'vitest';
import type { StoryNode } from '$lib/campaigns/types';
import { GONE, placeName, storyPlaces, timeline } from './place';
import type { EntrySummary } from './types';

const node = (id: string, children: StoryNode[] = []): StoryNode => ({
  id,
  parentId: '',
  name: id.toUpperCase(),
  summary: '',
  position: 0,
  createdAt: '',
  children
});

const places = storyPlaces([node('a', [node('b', [node('c')])]), node('d')]);

const entry = (id: string, storyId: string): EntrySummary => ({
  id,
  title: '',
  storyId,
  tags: [],
  createdAt: '',
  updatedAt: ''
});

describe('places of a story', () => {
  it('lists every level in reading order, named from the scenario down', () => {
    expect(places.map(({ id }) => id)).toEqual(['a', 'b', 'c', 'd']);
    expect(placeName(places[2]!)).toBe('A › B › C');
  });
});

describe('timeline', () => {
  const read = (...newestFirst: EntrySummary[]) =>
    timeline(newestFirst, places).map(({ storyId, entries }) => [
      storyId,
      entries.map((item) => item.id)
    ]);

  it('reads oldest first and keeps the order of play when going back to a place', () => {
    expect(read(entry('4', 'c'), entry('3', 'd'), entry('2', 'c'), entry('1', 'c'))).toEqual([
      ['c', ['1', '2']],
      ['d', ['3']],
      ['c', ['4']]
    ]);
  });

  it('keeps apart the campaign itself and what has been deleted', () => {
    expect(read(entry('3', 'y'), entry('2', 'x'), entry('1', ''))).toEqual([
      ['', ['1']],
      [GONE, ['2', '3']]
    ]);
  });

  it('is empty without entries', () => {
    expect(read()).toEqual([]);
  });
});
