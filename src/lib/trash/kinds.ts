import { elementTrashKind } from '$lib/campaigns/elements';
import { mediaTrashKind } from '$lib/campaigns/media';
import { CAMPAIGN_KIND, campaignTrashKind, storyTrashKind } from '$lib/campaigns/trash-kinds';
import { HISTORY_KIND, historyTrashKind } from '$lib/dice/history/store';
import { MACRO_KIND, macroTrashKind } from '$lib/dice/macros/store';
import type { MessageKey } from '$lib/i18n';
import { JOURNAL_KIND, journalTrashKind } from '$lib/journal/store';
import { ORACLE_HISTORY_KIND, oracleHistoryTrashKind } from '$lib/oracles/history/store';
import { PACK_KIND, packTrashKind } from '$lib/oracles/packs/store';
import { SCENE_KIND, sceneTrashKind } from '$lib/oracles/scene/store';
import { SHEET_KIND, sheetTrashKind } from '$lib/sheets/play/store';
import { TEMPLATE_KIND, templateTrashKind } from '$lib/sheets/template/store';
import { tauriCampaignFolders, tauriMedia, tauriSheets } from '$lib/storage/tauri';
import { TABLE_KIND, tableTrashKind } from '$lib/tables/library/store';
import type { TrashKinds } from './trash';

/** Items that can be deleted and restored; each module adds its own. */
export const KINDS: TrashKinds = {
  // Test item of development builds: it lives nowhere but in the trash.
  sample: { remove: () => [], restore: () => [] },
  [HISTORY_KIND]: historyTrashKind,
  [MACRO_KIND]: macroTrashKind,
  [TABLE_KIND]: tableTrashKind,
  [ORACLE_HISTORY_KIND]: oracleHistoryTrashKind,
  [SCENE_KIND]: sceneTrashKind,
  [PACK_KIND]: packTrashKind,
  [TEMPLATE_KIND]: templateTrashKind(tauriSheets.erase),
  // In the database of a campaign.
  [JOURNAL_KIND]: journalTrashKind,
  [SHEET_KIND]: sheetTrashKind,
  [CAMPAIGN_KIND]: campaignTrashKind(tauriCampaignFolders.remove),
  // The kind of a scenario, session or scene is its level.
  scenario: storyTrashKind('scenario'),
  session: storyTrashKind('session'),
  scene: storyTrashKind('scene'),
  // Likewise, the kind of an element of a campaign is its own.
  character: elementTrashKind,
  location: elementTrashKind,
  faction: elementTrashKind,
  item: elementTrashKind,
  thread: elementTrashKind,
  clock: elementTrashKind,
  gauge: elementTrashKind,
  note: elementTrashKind
};

/**
 * The kinds of the trash of a campaign, or of the library for none: erasing a media file takes
 * the campaign whose folder holds it.
 */
export function kindsOf(campaign?: string): TrashKinds {
  if (!campaign) return KINDS;
  const media = mediaTrashKind((file) => tauriMedia.remove(campaign, file));
  return { ...KINDS, image: media, map: media };
}

export const KIND_LABELS: Readonly<Record<string, MessageKey>> = {
  sample: 'trash.kind.sample',
  [HISTORY_KIND]: 'trash.kind.rolls',
  [MACRO_KIND]: 'trash.kind.macro',
  [TABLE_KIND]: 'trash.kind.table',
  [ORACLE_HISTORY_KIND]: 'trash.kind.oracleHistory',
  [SCENE_KIND]: 'trash.kind.sceneItem',
  [PACK_KIND]: 'trash.kind.oraclePack',
  [TEMPLATE_KIND]: 'trash.kind.sheetTemplate',
  [JOURNAL_KIND]: 'trash.kind.journal',
  [SHEET_KIND]: 'trash.kind.characterSheet',
  [CAMPAIGN_KIND]: 'trash.kind.campaign',
  scenario: 'trash.kind.scenario',
  session: 'trash.kind.session',
  scene: 'trash.kind.scene',
  character: 'trash.kind.character',
  location: 'trash.kind.location',
  faction: 'trash.kind.faction',
  item: 'trash.kind.item',
  thread: 'trash.kind.thread',
  clock: 'trash.kind.clock',
  gauge: 'trash.kind.gauge',
  note: 'trash.kind.note',
  image: 'trash.kind.image',
  map: 'trash.kind.map'
};
