/** A campaign and what it holds. Each campaign lives in its own database (ADR-004, ADR-031). */

export const CAMPAIGN_LIMITS = { name: 100, genre: 60, system: 100, aiPrompt: 4000 } as const;
export const STORY_LIMITS = { name: 150, summary: 4000 } as const;

export const ELEMENT_LIMITS = { name: 100, description: 4000 } as const;

/** What a campaign keeps track of, besides its story (ADR-033). */
export const ELEMENT_KINDS = [
  'character',
  'location',
  'faction',
  'item',
  'thread',
  'clock',
  'gauge',
  'note'
] as const;
export type ElementKind = (typeof ELEMENT_KINDS)[number];

export interface CampaignElement {
  readonly id: string;
  readonly kind: ElementKind;
  readonly name: string;
  /** What it was called before, oldest first: links written then still lead to it. */
  readonly formerNames: readonly string[];
  readonly description: string;
  /** False for a resolved thread or a character who left. */
  readonly active: boolean;
  /** A character played by the player, not by the oracle. */
  readonly player: boolean;
  /** Filled segments of a clock, or level of a gauge; 0 for the other kinds. */
  readonly value: number;
  /** Segments of a clock, or maximum of a gauge; 0 for the other kinds. */
  readonly size: number;
  /** ISO 8601. */
  readonly createdAt: string;
}

export const MEDIA_KINDS = ['image', 'map'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export const MEDIA_LIMITS = { name: 100, description: 4000 } as const;

/** A picture or a map, copied into the folder of its campaign (ADR-035). */
export interface CampaignMedia {
  readonly id: string;
  readonly kind: MediaKind;
  readonly name: string;
  readonly description: string;
  /** Name of the file in the media folder. */
  readonly file: string;
  /** ISO 8601. */
  readonly createdAt: string;
}

/** Suggestions only: the genre is free text. */
export const GENRES = [
  'fantasy',
  'contemporary',
  'scienceFiction',
  'horror',
  'investigation',
  'cyberpunk',
  'western',
  'postApocalyptic'
] as const;

export interface Campaign {
  /** Also the name of its folder. */
  readonly id: string;
  readonly name: string;
  readonly genre: string;
  /** Game system, free text; empty means generic. */
  readonly system: string;
  /** Language of the content, such as `fr-CA`. */
  readonly language: string;
  /** Skin that goes with the campaign; empty for none. */
  readonly skin: string;
  /** System prompt of the AI assistant, optional. */
  readonly aiPrompt: string;
  /** ISO 8601. */
  readonly createdAt: string;
}

/** The three levels under a campaign (ADR-032), from the outermost. */
export const LEVELS = ['scenario', 'session', 'scene'] as const;
export type Level = (typeof LEVELS)[number];

/** A scenario (or chapter), a session or a scene. */
export interface StoryItem {
  readonly id: string;
  /** The item it belongs to; empty for a scenario. */
  readonly parentId: string;
  readonly name: string;
  readonly summary: string;
  /** Rank among its siblings. */
  readonly position: number;
  readonly createdAt: string;
}

export interface StoryNode extends StoryItem {
  /** In reading order; a scene has none. */
  readonly children: readonly StoryNode[];
}

export interface LoadedCampaign extends Campaign {
  /** Put away: listed apart, and not played. */
  readonly archived: boolean;
  readonly scenarios: readonly StoryNode[];
  /** The scene being played, if any; may name a scene that is in the trash. */
  readonly currentSceneId: string;
  /** In the order they were added. */
  readonly elements: readonly CampaignElement[];
  /** Pictures and maps, in the order they were added. */
  readonly media: readonly CampaignMedia[];
  /** Level of the oracle's tension counter; 0 when it is off. */
  readonly tension: number;
}
