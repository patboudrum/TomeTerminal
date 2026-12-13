import { describe, expect, it } from 'vitest';
import {
  editCampaignDraft,
  editScenarioDraft,
  newCampaignDraft,
  newScenarioDraft,
  toCampaign,
  toScenario
} from './draft';
import { CAMPAIGN_LIMITS, SCENARIO_LIMITS } from './types';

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

describe('scenario drafts', () => {
  it('makes a scenario, then changes it in place', () => {
    const before = toScenario({ ...newScenarioDraft('c'), name: ' Prologue ' });
    expect(before).toMatchObject({ name: 'Prologue', summary: '', position: 0 });
    const draft = editScenarioDraft('c', { ...before, position: 3 });
    expect(draft).toMatchObject({ id: before.id, isNew: false, campaignId: 'c' });
    expect(toScenario({ ...draft, summary: 'x' }, { ...before, position: 3 })).toEqual({
      ...before,
      summary: 'x',
      position: 3
    });
  });

  it('refuses a missing title or a summary too long', () => {
    const draft = newScenarioDraft('c');
    expect(() => toScenario(draft)).toThrow();
    const summary = 'a'.repeat(SCENARIO_LIMITS.summary + 1);
    expect(() => toScenario({ ...draft, name: 'n', summary })).toThrow();
  });
});
