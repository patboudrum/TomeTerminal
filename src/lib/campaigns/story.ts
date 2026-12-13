/** The tree of a campaign: scenarios, their sessions, their scenes. */
import { LEVELS, type Level, type LoadedCampaign, type StoryItem, type StoryNode } from './types';

export const childLevel = (level: Level) =>
  LEVELS[LEVELS.indexOf(level) + 1] as Exclude<Level, 'scenario'> | undefined;

/** Items of every level, already in reading order, as a tree. */
export function buildTree(items: Readonly<Record<Level, readonly StoryItem[]>>): StoryNode[] {
  const under = (level: Level, parentId: string): StoryNode[] => {
    const next = childLevel(level);
    return items[level]
      .filter((item) => item.parentId === parentId)
      .map((item) => ({ ...item, children: next ? under(next, item.id) : [] }));
  };
  return under('scenario', '');
}

export interface PlacedScene {
  readonly scenario: StoryNode;
  readonly session: StoryNode;
  readonly scene: StoryNode;
}

/** Every scene of a campaign, in reading order, with what it belongs to. */
export const allScenes = (campaign: LoadedCampaign): PlacedScene[] =>
  campaign.scenarios.flatMap((scenario) =>
    scenario.children.flatMap((session) =>
      session.children.map((scene) => ({ scenario, session, scene }))
    )
  );

export const currentScene = (campaign: LoadedCampaign | undefined): PlacedScene | undefined =>
  campaign && allScenes(campaign).find(({ scene }) => scene.id === campaign.currentSceneId);

/** What the player is in the middle of, as noted on a roll. Names are copied: they may change. */
export function playContext(campaign: LoadedCampaign | undefined) {
  if (!campaign) return undefined;
  const scene = currentScene(campaign)?.scene;
  return {
    campaignId: campaign.id,
    campaign: campaign.name,
    ...(scene && { sceneId: scene.id, scene: scene.name })
  };
}

/** How many sessions the campaign has: the next one is numbered after them. */
export const sessionCount = (campaign: LoadedCampaign): number =>
  campaign.scenarios.reduce((count, scenario) => count + scenario.children.length, 0);
