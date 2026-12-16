import { beforeEach, describe, expect, it } from 'vitest';
import { newCampaignDraft } from '../draft';
import { screen } from './screen.svelte';
import { applyTarget } from './target';

beforeEach(() => {
  Object.assign(screen, {
    selected: null,
    draft: null,
    story: null,
    open: {},
    reveal: null,
    view: 'story',
    kind: 'character',
    mediaKind: 'image'
  });
});

describe('opening the campaigns screen', () => {
  it('unfolds the story down to a scene', () => {
    screen.view = 'media';
    applyTarget({ view: 'story', campaignId: 'c', open: ['act', 'night'], sceneId: 'inn' });
    expect(screen).toMatchObject({ selected: 'c', view: 'story', reveal: 'inn', story: null });
    expect(screen.open).toEqual({ act: true, night: true });
  });

  it('starts a scene in a session', () => {
    applyTarget({ view: 'story', campaignId: 'c', newSceneIn: 'night' });
    expect(screen.story).toMatchObject({
      level: 'scene',
      campaignId: 'c',
      parentId: 'night',
      isNew: true
    });
  });

  it('shows a kind of element or media, or just a campaign', () => {
    applyTarget({ view: 'elements', campaignId: 'c', kind: 'thread' });
    expect(screen).toMatchObject({ view: 'elements', kind: 'thread' });
    applyTarget({ view: 'media', campaignId: 'd', kind: 'map' });
    expect(screen).toMatchObject({ selected: 'd', view: 'media', mediaKind: 'map' });
    applyTarget({ view: 'campaign', campaignId: 'e' });
    expect(screen).toMatchObject({ selected: 'e', view: 'media' });
  });

  it('starts a campaign without losing one being written', () => {
    applyTarget({ view: 'new', language: 'en' });
    expect(screen.draft).toMatchObject({ isNew: true, language: 'en' });
    const typed = { ...newCampaignDraft('en'), name: 'typed' };
    screen.draft = typed;
    applyTarget({ view: 'new', language: 'en' });
    expect(screen.draft?.name).toBe('typed');
  });
});
