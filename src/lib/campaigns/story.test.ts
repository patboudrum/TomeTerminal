import { describe, expect, it } from 'vitest';
import { allScenes, buildTree, childLevel, currentScene, playContext, sessionCount } from './story';
import type { LoadedCampaign, StoryItem } from './types';

const item = (id: string, parentId = ''): StoryItem => ({
  id,
  parentId,
  name: id.toUpperCase(),
  summary: '',
  position: 0,
  createdAt: '2026-12-13'
});

const campaign = (currentSceneId = ''): LoadedCampaign => ({
  id: 'c',
  name: 'Terres',
  genre: '',
  system: '',
  language: 'fr-CA',
  skin: '',
  aiPrompt: '',
  createdAt: '2026-12-13',
  archived: false,
  currentSceneId,
  elements: [],
  media: [],
  tension: 0,
  scenarios: buildTree({
    scenario: [item('a'), item('b')],
    session: [item('s1', 'b'), item('s2', 'a'), item('lost', 'gone')],
    scene: [item('x', 's1'), item('y', 's2'), item('z', 's2')]
  })
});

describe('story tree', () => {
  it('goes from scenarios to scenes', () => {
    expect(['scenario', 'session', 'scene'].map((l) => childLevel(l as 'scene'))).toEqual([
      'session',
      'scene',
      undefined
    ]);
  });

  it('places each item under its own, keeping the order given', () => {
    const shape = allScenes(campaign()).map(
      ({ scenario, session, scene }) => `${scenario.id}/${session.id}/${scene.id}`
    );
    expect(shape).toEqual(['a/s2/y', 'a/s2/z', 'b/s1/x']);
  });

  it('counts the sessions of every scenario, leaving out those of none', () => {
    expect(sessionCount(campaign())).toBe(2);
  });

  it('finds the scene being played', () => {
    expect(currentScene(campaign('z'))?.session.id).toBe('s2');
    expect(currentScene(campaign('gone'))).toBeUndefined();
    expect(currentScene(undefined)).toBeUndefined();
  });

  it('copies the campaign and scene being played', () => {
    expect(playContext(undefined)).toBeUndefined();
    expect(playContext(campaign())).toEqual({ campaignId: 'c', campaign: 'Terres' });
    expect(playContext(campaign('x'))).toEqual({
      campaignId: 'c',
      campaign: 'Terres',
      sceneId: 'x',
      scene: 'X'
    });
  });
});
