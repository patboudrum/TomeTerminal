import { describe, expect, it } from 'vitest';
import {
  editCampaignDraft,
  editStoryDraft,
  newCampaignDraft,
  newStoryDraft,
  toCampaign,
  toStoryItem
} from './draft';
import { CAMPAIGN_LIMITS, STORY_LIMITS } from './types';

const filled = () => ({
  ...newCampaignDraft('fr-CA'),
  name: '  Les Terres Grises ',
  genre: ' Fantasy ',
  system: '',
  skin: 'fantasy',
  aiPrompt: ' Sombre. '
});

describe('campaign drafts', () => {
  it('trims what was typed', () => {
    expect(toCampaign(filled())).toMatchObject({
      name: 'Les Terres Grises',
      genre: 'Fantasy',
      system: '',
      language: 'fr-CA',
      skin: 'fantasy',
      aiPrompt: 'Sombre.'
    });
  });

  it('keeps the identity and creation date of the campaign changed', () => {
    const before = { ...toCampaign(filled()), createdAt: '2026-01-01T00:00:00.000Z' };
    const draft = { ...editCampaignDraft(before), name: 'Autre' };
    expect(draft.isNew).toBe(false);
    expect(toCampaign(draft, before)).toEqual({ ...before, name: 'Autre' });
  });

  it('refuses a missing name or a text too long', () => {
    for (const change of [
      { name: '  ' },
      { name: 'a'.repeat(CAMPAIGN_LIMITS.name + 1) },
      { aiPrompt: 'a'.repeat(CAMPAIGN_LIMITS.aiPrompt + 1) }
    ]) {
      expect(() => toCampaign({ ...filled(), ...change })).toThrow();
    }
  });
});

describe('story drafts', () => {
  it('makes an item under its parent, then changes it in place', () => {
    const before = toStoryItem({ ...newStoryDraft('session', 'c', 'parent'), name: ' Un ' });
    expect(before).toMatchObject({ name: 'Un', parentId: 'parent', summary: '', position: 0 });
    const placed = { ...before, position: 3 };
    const draft = editStoryDraft('session', 'c', placed);
    expect(draft).toMatchObject({ id: before.id, isNew: false, campaignId: 'c', level: 'session' });
    // An edit never moves the item under another one.
    expect(toStoryItem({ ...draft, parentId: 'other', summary: 'x' }, placed)).toEqual({
      ...placed,
      summary: 'x'
    });
  });

  it('starts with the name it is given, and belongs to nothing by default', () => {
    expect(newStoryDraft('scenario', 'c')).toMatchObject({ parentId: '', name: '' });
    expect(newStoryDraft('session', 'c', 'p', 'Session 2').name).toBe('Session 2');
  });

  it('refuses a missing title or a summary too long', () => {
    const draft = newStoryDraft('scene', 'c', 'p');
    expect(() => toStoryItem(draft)).toThrow();
    const summary = 'a'.repeat(STORY_LIMITS.summary + 1);
    expect(() => toStoryItem({ ...draft, name: 'n', summary })).toThrow();
  });
});
