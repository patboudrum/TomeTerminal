/** What the campaigns screen keeps while the player goes elsewhere. */
import type { CampaignDraft, ElementDraft, MediaDraft, StoryDraft } from '../draft';
import type { ElementKind, MediaKind } from '../types';

export const screen = $state<{
  /** The campaign shown; `null` for the current one. */
  selected: string | null;
  /** Whether the archived campaigns are listed. */
  showArchived: boolean;
  /** The campaign being written. */
  draft: CampaignDraft | null;
  /** The scenario, session or scene being written, if any. */
  story: StoryDraft | null;
  /** Which items show their contents; absent means as by default. */
  open: Record<string, boolean>;
  /** A scene to bring into view and focus, once. */
  reveal: string | null;
  /** Which part of a campaign is looked at. */
  view: 'story' | 'elements' | 'media';
  kind: ElementKind;
  /** The element being written, if any. */
  element: ElementDraft | null;
  mediaKind: MediaKind;
  /** The media being changed, if any. */
  media: MediaDraft | null;
}>({
  selected: null,
  showArchived: false,
  draft: null,
  story: null,
  open: {},
  reveal: null,
  view: 'story',
  kind: 'character',
  element: null,
  mediaKind: 'image',
  media: null
});
