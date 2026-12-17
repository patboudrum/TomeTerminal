/** Where the campaigns screen can be asked to open from elsewhere. */
import { newCampaignDraft, newStoryDraft } from '../draft';
import type { ElementKind, MediaKind } from '../types';
import { screen } from './screen.svelte';

/** Sent as it is to a detached window: values only. */
export type CampaignTarget =
  | { readonly view: 'campaign'; readonly campaignId: string }
  | {
      readonly view: 'story';
      readonly campaignId: string;
      /** Scenario and session to unfold. */
      readonly open?: readonly string[];
      /** A scene to bring into view. */
      readonly sceneId?: string;
      /** The session to start writing a scene in. */
      readonly newSceneIn?: string;
    }
  | {
      readonly view: 'elements';
      readonly campaignId: string;
      readonly kind: ElementKind;
      /** An element to bring into view. */
      readonly elementId?: string;
    }
  | { readonly view: 'media'; readonly campaignId: string; readonly kind: MediaKind }
  | { readonly view: 'new'; readonly language: string };

export function applyTarget(target: CampaignTarget): void {
  if (target.view === 'new') {
    // What is already being written is kept.
    screen.draft ??= newCampaignDraft(target.language);
    return;
  }
  screen.selected = target.campaignId;
  if (target.view === 'campaign') return;
  screen.view = target.view;
  if (target.view === 'elements') {
    screen.kind = target.kind;
    screen.reveal = target.elementId ?? null;
  } else if (target.view === 'media') screen.mediaKind = target.kind;
  else {
    for (const id of target.open ?? []) screen.open[id] = true;
    screen.reveal = target.sceneId ?? null;
    if (target.newSceneIn) {
      screen.story = newStoryDraft('scene', target.campaignId, target.newSceneIn);
    }
  }
}
