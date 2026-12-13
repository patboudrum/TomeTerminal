/** What the campaigns screen keeps while the player goes elsewhere. */
import type { CampaignDraft, ScenarioDraft } from '../draft';

export const screen = $state<{
  /** The campaign shown; `null` for the current one. */
  selected: string | null;
  /** The campaign being written. */
  draft: CampaignDraft | null;
  /** The scenario being written, if any. */
  scenario: ScenarioDraft | null;
}>({ selected: null, draft: null, scenario: null });
