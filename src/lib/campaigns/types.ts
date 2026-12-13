/** A campaign and its scenarios. Each campaign lives in its own database (ADR-004, ADR-031). */

export const CAMPAIGN_LIMITS = { name: 100, genre: 60, system: 100, aiPrompt: 4000 } as const;
export const SCENARIO_LIMITS = { name: 150, summary: 4000 } as const;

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

/** A scenario or chapter. */
export interface Scenario {
  readonly id: string;
  readonly name: string;
  readonly summary: string;
  /** Rank within the campaign. */
  readonly position: number;
  readonly createdAt: string;
}

export interface LoadedCampaign extends Campaign {
  /** In reading order. */
  readonly scenarios: readonly Scenario[];
}
