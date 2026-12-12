import { HISTORY_KIND, historyTrashKind } from '$lib/dice/history/store';
import { MACRO_KIND, macroTrashKind } from '$lib/dice/macros/store';
import type { MessageKey } from '$lib/i18n';
import { ORACLE_HISTORY_KIND, oracleHistoryTrashKind } from '$lib/oracles/history/store';
import { PACK_KIND, packTrashKind } from '$lib/oracles/packs/store';
import { SCENE_KIND, sceneTrashKind } from '$lib/oracles/scene/store';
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
  [PACK_KIND]: packTrashKind
};

export const KIND_LABELS: Readonly<Record<string, MessageKey>> = {
  sample: 'trash.kind.sample',
  [HISTORY_KIND]: 'trash.kind.rolls',
  [MACRO_KIND]: 'trash.kind.macro',
  [TABLE_KIND]: 'trash.kind.table',
  [ORACLE_HISTORY_KIND]: 'trash.kind.oracleHistory',
  [SCENE_KIND]: 'trash.kind.sceneItem',
  [PACK_KIND]: 'trash.kind.oraclePack'
};
