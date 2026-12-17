/** The side of the main window: does what detached windows ask, and publishes the shared state. */
import { showInCampaigns } from '$lib/campaigns/ui/navigate';
import { emit } from '@tauri-apps/api/event';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import {
  campaignsFailed,
  deleteCampaign,
  deleteStoryItem,
  getCampaigns,
  getUnreadableCampaigns,
  moveStoryItem,
  playScene,
  saveCampaign,
  saveStoryItem,
  setCampaignTension
} from '$lib/campaigns/service.svelte';
import {
  deleteElement,
  saveElement,
  stepElement,
  toggleElement
} from '$lib/campaigns/element-service.svelte';
import { addMedia, deleteMedia, saveMedia } from '$lib/campaigns/media-service.svelte';
import {
  adoptCampaign,
  duplicateCampaign,
  setArchived
} from '$lib/campaigns/archive-service.svelte';
import {
  clearRolls,
  getHistory,
  historyFailed,
  recordRoll,
  showMoreRolls
} from '$lib/dice/history/service.svelte';
import {
  deleteMacro,
  getMacros,
  macrosFailed,
  saveMacro,
  toggleFavorite
} from '$lib/dice/macros/service.svelte';
import { sendToJournal } from '$lib/journal/send';
import { getLastRoll, showRoll } from '$lib/dice/ui/roller.svelte';
import {
  createEntry,
  deleteEntry,
  getJournalRevision,
  saveEntry
} from '$lib/journal/service.svelte';
import { getNextRedo, getNextUndo, getNotice, redo, undo } from '$lib/history/undo.svelte';
import { choose, getChoices, getSettingsWarning } from '$lib/settings/preferences.svelte';
import {
  clearOracleHistory,
  getOracleHistory,
  oracleHistoryFailed,
  recordEntry,
  showMoreEntries
} from '$lib/oracles/history/service.svelte';
import { deletePack, getPacks, packsFailed, savePack } from '$lib/oracles/packs/service.svelte';
import {
  adoptSceneItems,
  deleteSceneItem,
  getFreeItems,
  saveSceneItem,
  sceneFailed,
  toggleSceneItem
} from '$lib/oracles/scene/service.svelte';
import { getLastEntry, showEntry } from '$lib/oracles/ui/oracle.svelte';
import type { ModuleId } from '$lib/shell/modules';
import {
  deleteToTrash,
  emptyTrash,
  getEntries,
  hasFailed,
  needsParent,
  onDataFolderChanged,
  purgeFromTrash,
  refreshTrash,
  restoreFromTrash
} from '$lib/trash/service.svelte';
import {
  deleteTable,
  duplicateTable,
  getTables,
  importTables,
  renameFolder,
  saveTable,
  tablesFailed,
  toggleTableFavorite
} from '$lib/tables/library/service.svelte';
import { getLastDraw, showDraw } from '$lib/tables/ui/drawer.svelte';
import { attachModule, focusWindow, getDetached } from './detached.svelte';
import {
  REPLY_EVENT,
  REQUEST_EVENT,
  STATE_EVENT,
  unpackChanges,
  type Operations,
  type Snapshot
} from './protocol';
import { createResponder, type Request } from './remote';

/** Reactive: read in an effect, it re-runs at each change of the shared state. */
export function takeSnapshot(): Snapshot {
  return {
    choices: getChoices(),
    warning: getSettingsWarning(),
    nextUndo: getNextUndo(),
    nextRedo: getNextRedo(),
    notice: getNotice(),
    // Detached windows act on entries by id: what it takes to restore them stays here.
    trash: getEntries()?.map((entry) => ({ ...entry, payload: null })) ?? null,
    trashFailed: hasFailed(),
    trashNeedsParent: needsParent(),
    roll: getLastRoll(),
    history: getHistory(),
    historyFailed: historyFailed(),
    macros: getMacros(),
    macrosFailed: macrosFailed(),
    tables: getTables(),
    tablesFailed: tablesFailed(),
    draw: getLastDraw(),
    oracle: getLastEntry(),
    oracleHistory: getOracleHistory(),
    oracleFailed: oracleHistoryFailed(),
    scene: getFreeItems(),
    sceneFailed: sceneFailed(),
    packs: getPacks(),
    packsFailed: packsFailed(),
    campaigns: getCampaigns(),
    campaignsUnreadable: getUnreadableCampaigns(),
    campaignsFailed: campaignsFailed(),
    journalRevision: getJournalRevision()
  };
}

export function publish(snapshot: Snapshot): Promise<void> {
  return emit(STATE_EVENT, snapshot).catch((error: unknown) => console.error(error));
}

let smokeCall = () => {};

/** For the smoke test: resolves when a detached window reports. */
export const smokeCallReceived = () => new Promise<void>((resolve) => (smokeCall = resolve));

export async function serveDetachedWindows(openModule: (id: ModuleId) => void): Promise<void> {
  async function open(id: ModuleId) {
    if (getDetached().includes(id)) return focusWindow(id);
    openModule(id);
    await focusWindow();
  }

  const handlers: { [K in keyof Operations]: (arg: Operations[K]) => unknown } = {
    hello: () => publish(takeSnapshot()),
    open,
    attach: async (id) => {
      await attachModule(id);
      await open(id);
    },
    choose: (changes) => choose(unpackChanges(changes)),
    undo,
    redo,
    'trash.delete': deleteToTrash,
    'trash.restore': restoreFromTrash,
    'trash.purge': purgeFromTrash,
    'trash.empty': emptyTrash,
    'trash.refresh': refreshTrash,
    dataFolderChanged: onDataFolderChanged,
    'dice.roll': (roll) => {
      showRoll(roll);
      return recordRoll(roll);
    },
    'dice.more': showMoreRolls,
    'dice.clear': clearRolls,
    'dice.macro.save': saveMacro,
    'dice.macro.favorite': toggleFavorite,
    'dice.macro.delete': deleteMacro,
    'tables.save': async (draft) => {
      // The form keeps what was typed when the reply says it failed.
      if (!(await saveTable(draft))) throw new Error('The table was not saved');
    },
    'tables.import': async (request) => {
      if (!(await importTables(request))) throw new Error('The tables were not imported');
    },
    'tables.duplicate': ({ id, copyId, name }) => duplicateTable(id, copyId, name),
    'tables.favorite': toggleTableFavorite,
    'tables.folder': ({ from, to }) => renameFolder(from, to),
    'tables.delete': deleteTable,
    'tables.draw': showDraw,
    'oracle.ask': (entry) => {
      showEntry(entry);
      return recordEntry(entry);
    },
    'oracle.more': showMoreEntries,
    'oracle.clear': clearOracleHistory,
    'scene.save': saveSceneItem,
    'scene.toggle': toggleSceneItem,
    'scene.delete': deleteSceneItem,
    'packs.save': async (pack) => {
      // The window that imported says so when the reply fails.
      if (!(await savePack(pack))) throw new Error('The pack was not saved');
    },
    'packs.delete': deletePack,
    // The forms keep what was typed when the reply says it failed.
    'campaigns.save': async (draft) => {
      if (!(await saveCampaign(draft))) throw new Error('The campaign was not saved');
    },
    'campaigns.delete': deleteCampaign,
    'campaigns.archive': ({ id, archived }) => setArchived(id, archived),
    'campaigns.copy': async (duplication) => {
      if (!(await duplicateCampaign(duplication))) throw new Error('The campaign was not copied');
    },
    // The error says why an archive was refused.
    'campaigns.adopt': adoptCampaign,
    'story.save': async (draft) => {
      if (!(await saveStoryItem(draft))) throw new Error('The item was not saved');
    },
    'story.move': ({ step, ...item }) => moveStoryItem(item, step),
    'story.delete': deleteStoryItem,
    'story.play': ({ campaignId, sceneId }) => playScene(campaignId, sceneId),
    'elements.save': async (draft) => {
      if (!(await saveElement(draft))) throw new Error('The element was not saved');
    },
    'elements.toggle': async ({ campaignId, id }) => {
      if (!(await toggleElement(campaignId, id))) throw new Error('The element was not changed');
    },
    'elements.delete': ({ campaignId, id }) => deleteElement(campaignId, id),
    'elements.step': async ({ campaignId, id, step }) => {
      if (!(await stepElement(campaignId, id, step)))
        throw new Error('The element was not changed');
    },
    'media.add': async (addition) => {
      if (!(await addMedia(addition))) throw new Error('The media were not added');
    },
    'media.save': async (draft) => {
      if (!(await saveMedia(draft))) throw new Error('The media was not saved');
    },
    'media.delete': ({ campaignId, id }) => deleteMedia(campaignId, id),
    'campaigns.tension': ({ campaignId, level }) => setCampaignTension(campaignId, level),
    'scene.adopt': adoptSceneItems,
    'campaigns.show': async (target) => {
      await showInCampaigns(target);
      // In a detached window, going there brought it to the front.
      if (!getDetached().includes('campaigns')) await focusWindow();
    },
    'journal.append': async ({ campaignId, block }) => {
      if (!(await sendToJournal(campaignId, block))) throw new Error('Nothing was added');
    },
    'journal.create': createEntry,
    'journal.save': saveEntry,
    'journal.delete': deleteEntry,
    smoke: () => smokeCall()
  };

  const own = getCurrentWebviewWindow();
  const respond = createResponder(handlers, (to, reply) => own.emitTo(to, REPLY_EVENT, reply));
  await own.listen<Request>(REQUEST_EVENT, (event) => void respond(event.payload));
}
