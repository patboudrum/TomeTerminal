/** A campaign and what it holds. Each campaign lives in its own database (ADR-004, ADR-031). */

export const CAMPAIGN_LIMITS = { name: 100, genre: 60, system: 100, aiPrompt: 4000 } as const;
export const STORY_LIMITS = { name: 150, summary: 4000 } as const;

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
  readonly scenarios: readonly StoryNode[];
  /** The scene being played, if any; may name a scene that is in the trash. */
  readonly currentSceneId: string;
}
