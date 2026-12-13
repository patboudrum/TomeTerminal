/** What the campaigns screen keeps while the player goes elsewhere. */
import type { CampaignDraft, StoryDraft } from '../draft';

export const screen = $state<{
  /** The campaign shown; `null` for the current one. */
  selected: string | null;
  /** The campaign being written. */
  draft: CampaignDraft | null;
  /** The scenario, session or scene being written, if any. */
  story: StoryDraft | null;
  /** Which items show their contents; absent means as by default. */
  open: Record<string, boolean>;
}>({ selected: null, draft: null, story: null, open: {} });
