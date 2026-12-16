/** What the dashboard says about a campaign, worked out from what it holds. Pure. */
import { sortElements } from '$lib/campaigns/elements';
import { currentScene } from '$lib/campaigns/story';
import type { CampaignElement, LoadedCampaign, StoryNode } from '$lib/campaigns/types';

export interface WhereWeAre {
  readonly scenario?: StoryNode;
  readonly session?: StoryNode;
  /** The scene being played; none once the player left it. */
  readonly scene?: StoryNode;
}

/** The scene being played and what holds it, else the last session in reading order. */
export function whereWeAre(campaign: LoadedCampaign): WhereWeAre {
  const playing = currentScene(campaign);
  if (playing) return playing;
  const sessions = campaign.scenarios.flatMap((scenario) =>
    scenario.children.map((session) => ({ scenario, session }))
  );
  return sessions.at(-1) ?? { scenario: campaign.scenarios.at(-1) };
}

export const openThreads = (campaign: LoadedCampaign, locale: string): CampaignElement[] =>
  sortElements(
    campaign.elements.filter(({ kind, active }) => kind === 'thread' && active),
    locale
  );

/** Clocks first, then gauges, each by name. */
export function progressOf(campaign: LoadedCampaign, locale: string): CampaignElement[] {
  const ofKind = (wanted: 'clock' | 'gauge') =>
    sortElements(
      campaign.elements.filter(({ kind }) => kind === wanted),
      locale
    );
  return [...ofKind('clock'), ...ofKind('gauge')];
}

/** Characters still around: the player's first. */
export const castOf = (campaign: LoadedCampaign, locale: string): CampaignElement[] =>
  sortElements(
    campaign.elements.filter(({ kind, active }) => kind === 'character' && active),
    locale
  ).sort((a, b) => Number(b.player) - Number(a.player));
