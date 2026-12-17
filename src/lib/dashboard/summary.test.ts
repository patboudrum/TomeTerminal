import { describe, expect, it } from 'vitest';
import type { CampaignElement, LoadedCampaign, StoryNode } from '$lib/campaigns/types';
import { castOf, openThreads, progressOf, whereWeAre } from './summary';

const node = (id: string, children: StoryNode[] = []): StoryNode => ({
  id,
  parentId: '',
  name: id,
  summary: '',
  position: 0,
  createdAt: '2026-12-16',
  children
});

const element = (
  name: string,
  kind: CampaignElement['kind'],
  more: Partial<CampaignElement> = {}
): CampaignElement => ({
  id: name,
  kind,
  name,
  formerNames: [],
  description: '',
  active: true,
  player: false,
  value: 0,
  size: 0,
  createdAt: '2026-12-16',
  ...more
});

const campaign = (more: Partial<LoadedCampaign>): LoadedCampaign => ({
  id: 'c',
  name: 'c',
  genre: '',
  system: '',
  language: 'en',
  skin: '',
  aiPrompt: '',
  createdAt: '2026-12-16',
  archived: false,
  scenarios: [],
  currentSceneId: '',
  elements: [],
  media: [],
  tension: 0,
  ...more
});

describe('where we are', () => {
  const scenarios = [
    node('act1', [node('night', [node('quay'), node('inn')])]),
    node('act2', [node('dawn', [node('road')])]),
    node('act3')
  ];
  const ids = (where: ReturnType<typeof whereWeAre>) => [
    where.scenario?.id,
    where.session?.id,
    where.scene?.id
  ];

  it('follows the scene being played, even in an older session', () => {
    const where = whereWeAre(campaign({ scenarios, currentSceneId: 'inn' }));
    expect(ids(where)).toEqual(['act1', 'night', 'inn']);
  });

  it('otherwise takes the last session, also when the scene is gone', () => {
    for (const currentSceneId of ['', 'deleted']) {
      const where = whereWeAre(campaign({ scenarios, currentSceneId }));
      expect(ids(where)).toEqual(['act2', 'dawn', undefined]);
    }
  });

  it('copes with a story that has no session, or nothing at all', () => {
    expect(ids(whereWeAre(campaign({ scenarios: [node('act')] })))).toEqual([
      'act',
      undefined,
      undefined
    ]);
    expect(ids(whereWeAre(campaign({})))).toEqual([undefined, undefined, undefined]);
  });
});

describe('dashboard lists', () => {
  const elements = [
    element('b thread', 'thread'),
    element('a thread', 'thread'),
    element('solved', 'thread', { active: false }),
    element('supplies', 'gauge'),
    element('tide', 'clock'),
    element('alarm', 'clock'),
    element('Odile', 'character'),
    element('Zed', 'character', { player: true }),
    element('gone', 'character', { active: false }),
    element('quay', 'location')
  ];
  const full = campaign({ elements });
  const names = (list: readonly CampaignElement[]) => list.map(({ name }) => name);

  it('shows the open threads by name', () => {
    expect(names(openThreads(full, 'en'))).toEqual(['a thread', 'b thread']);
  });

  it('shows clocks before gauges', () => {
    expect(names(progressOf(full, 'en'))).toEqual(['alarm', 'tide', 'supplies']);
  });

  it('shows who is around, the player first', () => {
    expect(names(castOf(full, 'en'))).toEqual(['Zed', 'Odile']);
  });
});
