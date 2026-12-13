/** What the player types, and what it becomes. */
import {
  CAMPAIGN_LIMITS,
  SCENARIO_LIMITS,
  type Campaign,
  type Scenario,
  type LoadedCampaign
} from './types';

type CampaignField = 'name' | 'genre' | 'system' | 'language' | 'skin' | 'aiPrompt';

export type CampaignDraft = { id: string; isNew: boolean } & { [K in CampaignField]: string };

export interface ScenarioDraft {
  id: string;
  isNew: boolean;
  campaignId: string;
  name: string;
  summary: string;
}

export const newCampaignDraft = (language: string): CampaignDraft => ({
  id: crypto.randomUUID(),
  isNew: true,
  name: '',
  genre: '',
  system: '',
  language,
  skin: '',
  aiPrompt: ''
});

export const editCampaignDraft = (campaign: Campaign | LoadedCampaign): CampaignDraft => ({
  id: campaign.id,
  isNew: false,
  name: campaign.name,
  genre: campaign.genre,
  system: campaign.system,
  language: campaign.language,
  skin: campaign.skin,
  aiPrompt: campaign.aiPrompt
});

export const newScenarioDraft = (campaignId: string): ScenarioDraft => ({
  id: crypto.randomUUID(),
  isNew: true,
  campaignId,
  name: '',
  summary: ''
});

export const editScenarioDraft = (campaignId: string, scenario: Scenario): ScenarioDraft => ({
  id: scenario.id,
  isNew: false,
  campaignId,
  name: scenario.name,
  summary: scenario.summary
});

function text(value: string, limit: number, required = false): string {
  const trimmed = value.trim();
  if ((required && !trimmed) || trimmed.length > limit) throw new Error('Invalid draft');
  return trimmed;
}

/** The campaign a draft becomes, over the existing one if any; throws when unusable. */
export function toCampaign(draft: CampaignDraft, existing?: Campaign): Campaign {
  return {
    id: draft.id,
    name: text(draft.name, CAMPAIGN_LIMITS.name, true),
    genre: text(draft.genre, CAMPAIGN_LIMITS.genre),
    system: text(draft.system, CAMPAIGN_LIMITS.system),
    language: draft.language,
    skin: draft.skin,
    aiPrompt: text(draft.aiPrompt, CAMPAIGN_LIMITS.aiPrompt),
    createdAt: existing?.createdAt ?? new Date().toISOString()
  };
}

/** Same for a scenario; a new one takes its rank when it is stored. */
export function toScenario(draft: ScenarioDraft, existing?: Scenario): Scenario {
  return {
    id: draft.id,
    name: text(draft.name, SCENARIO_LIMITS.name, true),
    summary: text(draft.summary, SCENARIO_LIMITS.summary),
    position: existing?.position ?? 0,
    createdAt: existing?.createdAt ?? new Date().toISOString()
  };
}
