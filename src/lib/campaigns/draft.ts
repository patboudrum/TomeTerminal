/** What the player types, and what it becomes. */
import { formerNamesAfter } from './links';
import { isProgressKind, isValidProgress, PROGRESS_SIZES } from './progress';
import {
  CAMPAIGN_LIMITS,
  ELEMENT_LIMITS,
  MEDIA_LIMITS,
  STORY_LIMITS,
  type Campaign,
  type CampaignElement,
  type CampaignMedia,
  type ElementKind,
  type MediaKind,
  type Level,
  type LoadedCampaign,
  type StoryItem
} from './types';

type CampaignField = 'name' | 'genre' | 'system' | 'language' | 'skin' | 'aiPrompt';

export type CampaignDraft = { id: string; isNew: boolean } & { [K in CampaignField]: string };

export interface StoryDraft {
  level: Level;
  id: string;
  isNew: boolean;
  campaignId: string;
  /** Empty for a scenario. */
  parentId: string;
  name: string;
  summary: string;
}
export interface ElementDraft {
  id: string;
  isNew: boolean;
  campaignId: string;
  kind: ElementKind;
  name: string;
  description: string;
  player: boolean;
  /** Both `null` while their field is empty. */
  value: number | null;
  size: number | null;
}

/** A media is only ever changed: it is made by picking a file. */
export interface MediaDraft {
  id: string;
  campaignId: string;
  kind: MediaKind;
  name: string;
  description: string;
}

export const editMediaDraft = (campaignId: string, media: CampaignMedia): MediaDraft => ({
  id: media.id,
  campaignId,
  kind: media.kind,
  name: media.name,
  description: media.description
});

export const newElementDraft = (campaignId: string, kind: ElementKind): ElementDraft => ({
  id: crypto.randomUUID(),
  isNew: true,
  campaignId,
  kind,
  name: '',
  description: '',
  player: false,
  value: 0,
  size: isProgressKind(kind) ? PROGRESS_SIZES[kind].initial : 0
});

export const editElementDraft = (campaignId: string, element: CampaignElement): ElementDraft => ({
  id: element.id,
  isNew: false,
  campaignId,
  kind: element.kind,
  name: element.name,
  description: element.description,
  player: element.player,
  value: element.value,
  size: element.size
});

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

export const newStoryDraft = (
  level: Level,
  campaignId: string,
  parentId = '',
  name = ''
): StoryDraft => ({
  level,
  id: crypto.randomUUID(),
  isNew: true,
  campaignId,
  parentId,
  name,
  summary: ''
});

export const editStoryDraft = (level: Level, campaignId: string, item: StoryItem): StoryDraft => ({
  level,
  id: item.id,
  isNew: false,
  campaignId,
  parentId: item.parentId,
  name: item.name,
  summary: item.summary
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

/** Same for a scenario, session or scene; a new one takes its rank when it is stored. */
export function toStoryItem(draft: StoryDraft, existing?: StoryItem): StoryItem {
  return {
    id: draft.id,
    parentId: existing?.parentId ?? draft.parentId,
    name: text(draft.name, STORY_LIMITS.name, true),
    summary: text(draft.summary, STORY_LIMITS.summary),
    position: existing?.position ?? 0,
    createdAt: existing?.createdAt ?? new Date().toISOString()
  };
}

function progress(kind: ElementKind, value: number | null, size: number | null) {
  if (!isProgressKind(kind)) return { value: 0, size: 0 };
  if (!isValidProgress(kind, value, size)) throw new Error('Invalid draft');
  return { value: value!, size: size! };
}

/** Same for an element; only a character can be the player's. */
export function toElement(draft: ElementDraft, existing?: CampaignElement): CampaignElement {
  const kind = existing?.kind ?? draft.kind;
  const name = text(draft.name, ELEMENT_LIMITS.name, true);
  return {
    id: draft.id,
    kind,
    name,
    formerNames: formerNamesAfter(existing, name),
    description: text(draft.description, ELEMENT_LIMITS.description),
    active: existing?.active ?? true,
    player: kind === 'character' && draft.player,
    ...progress(kind, draft.value, draft.size),
    createdAt: existing?.createdAt ?? new Date().toISOString()
  };
}

/** Same for a media, over the existing one. */
export function toEditedMedia(draft: MediaDraft, existing: CampaignMedia): CampaignMedia {
  return {
    ...existing,
    kind: draft.kind,
    name: text(draft.name, MEDIA_LIMITS.name, true),
    description: text(draft.description, MEDIA_LIMITS.description)
  };
}
