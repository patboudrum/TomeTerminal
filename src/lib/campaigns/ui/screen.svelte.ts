/** What the campaigns screen keeps while the player goes elsewhere. */
import type { CampaignDraft, ElementDraft, StoryDraft } from '../draft';
import type { ElementKind } from '../types';

export const screen = $state<{
  /** The campaign shown; `null` for the current one. */
  selected: string | null;
  /** The campaign being written. */
  draft: CampaignDraft | null;
  /** The scenario, session or scene being written, if any. */
  story: StoryDraft | null;
  /** Which items show their contents; absent means as by default. */
  open: Record<string, boolean>;
  /** Which part of a campaign is looked at. */
  view: 'story' | 'elements';
  kind: ElementKind;
  /** The element being written, if any. */
  element: ElementDraft | null;
}>({
  selected: null,
  draft: null,
  story: null,
  open: {},
  view: 'story',
  kind: 'character',
  element: null
});
