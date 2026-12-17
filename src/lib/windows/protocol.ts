/**
 * What windows say to each other. The main window holds the shared state and does all the
 * writing: detached windows ask it to act, and mirror what it publishes.
 */
import type { CampaignTarget } from '$lib/campaigns/ui/target';
import type { Duplication } from '$lib/campaigns/archive-service.svelte';
import type { CampaignDraft, ElementDraft, MediaDraft, StoryDraft } from '$lib/campaigns/draft';
import type { MediaAddition } from '$lib/campaigns/media-service.svelte';
import type { ItemRef } from '$lib/campaigns/service.svelte';
import type { LoadedCampaign } from '$lib/campaigns/types';
import type { Page, Roll } from '$lib/dice/history/store';
import type { Macro, MacroDraft } from '$lib/dice/macros/store';
import type { Description, Notice } from '$lib/history/undo.svelte';
import type { EntryRef, EntryUpdate, NewEntry } from '$lib/journal/service.svelte';
import type { Page as OraclePage } from '$lib/oracles/history/store';
import type { OraclePack } from '$lib/oracles/pack';
import type { SceneDraft } from '$lib/oracles/scene/store';
import type { OracleEntry, SceneItem } from '$lib/oracles/types';
import type { SettingsWarning } from '$lib/settings/preferences.svelte';
import type { Preferences } from '$lib/settings/settings';
import type { ModuleId } from '$lib/shell/modules';
import type { StoredTable, TableDraft } from '$lib/tables/library/draft';
import type { ImportRequest } from '$lib/tables/library/service.svelte';
import type { LastDraw } from '$lib/tables/ui/last-draw';
import type { PlacedDeletion, PlacedEntry } from '$lib/trash/several';

export const REQUEST_EVENT = 'app:request';
export const REPLY_EVENT = 'app:reply';
export const STATE_EVENT = 'app:state';
/** From the main window to a detached one: what to show in its module. */
export const SHOW_EVENT = 'app:show';
/** Sent by the native side, see `windows.rs`. */
export const CLOSED_EVENT = 'app:window-closed';

/** Operations of the main window, with their argument. */
export interface Operations {
  hello: undefined;
  open: ModuleId;
  attach: ModuleId;
  choose: PackedChanges;
  undo: undefined;
  redo: undefined;
  'trash.delete': PlacedDeletion;
  'trash.restore': string;
  'trash.purge': string;
  'trash.empty': undefined;
  'trash.refresh': undefined;
  dataFolderChanged: undefined;
  'dice.roll': Roll;
  'dice.more': undefined;
  'dice.clear': undefined;
  'dice.macro.save': MacroDraft;
  'dice.macro.favorite': string;
  'dice.macro.delete': string;
  'tables.save': TableDraft;
  'tables.import': ImportRequest;
  'tables.duplicate': { readonly id: string; readonly copyId: string; readonly name: string };
  'tables.favorite': string;
  'tables.folder': { readonly from: string; readonly to: string };
  'tables.delete': string;
  'tables.draw': LastDraw;
  'oracle.ask': OracleEntry;
  'oracle.more': undefined;
  'oracle.clear': undefined;
  'scene.save': SceneDraft;
  'scene.toggle': string;
  'scene.delete': string;
  'packs.save': OraclePack;
  'packs.delete': string;
  'campaigns.save': CampaignDraft;
  'campaigns.delete': string;
  'campaigns.archive': { readonly id: string; readonly archived: boolean };
  'campaigns.copy': Duplication;
  'campaigns.adopt': string;
  'story.save': StoryDraft;
  'story.move': ItemRef & { readonly step: -1 | 1 };
  'story.delete': ItemRef;
  'story.play': { readonly campaignId: string; readonly sceneId: string };
  'elements.save': ElementDraft;
  'elements.toggle': { readonly campaignId: string; readonly id: string };
  'elements.delete': { readonly campaignId: string; readonly id: string };
  'elements.step': { readonly campaignId: string; readonly id: string; readonly step: -1 | 1 };
  'media.add': MediaAddition;
  'media.save': MediaDraft;
  'media.delete': { readonly campaignId: string; readonly id: string };
  'campaigns.tension': { readonly campaignId: string; readonly level: number };
  'scene.adopt': undefined;
  'campaigns.show': CampaignTarget;
  'journal.append': { readonly campaignId: string; readonly block: string };
  'journal.create': NewEntry;
  'journal.save': EntryUpdate;
  'journal.delete': EntryRef;
  smoke: undefined;
}

export interface Snapshot {
  readonly choices: Preferences;
  readonly warning: SettingsWarning | null;
  readonly nextUndo?: Description;
  readonly nextRedo?: Description;
  readonly notice: Notice | null;
  readonly trash: readonly PlacedEntry[] | null;
  readonly trashFailed: boolean;
  readonly trashNeedsParent: boolean;
  readonly roll: Roll | null;
  readonly history: Page | null;
  readonly historyFailed: boolean;
  readonly macros: readonly Macro[] | null;
  readonly macrosFailed: boolean;
  readonly tables: readonly StoredTable[] | null;
  readonly tablesFailed: boolean;
  readonly draw: LastDraw | null;
  readonly oracle: OracleEntry | null;
  readonly oracleHistory: OraclePage | null;
  readonly oracleFailed: boolean;
  readonly scene: readonly SceneItem[] | null;
  readonly sceneFailed: boolean;
  readonly packs: readonly OraclePack[] | null;
  readonly packsFailed: boolean;
  readonly campaigns: readonly LoadedCampaign[] | null;
  readonly campaignsUnreadable: number;
  readonly campaignsFailed: boolean;
  readonly journalRevision: number;
}

export type PackedChanges = Readonly<Record<string, unknown>>;

// Messages are JSON, which drops `undefined`: here it means "back to the default".
export const packChanges = (changes: Preferences): PackedChanges =>
  Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, value ?? null]));

export const unpackChanges = (packed: PackedChanges): Preferences =>
  Object.fromEntries(
    Object.entries(packed).map(([key, value]) => [key, value ?? undefined])
  ) as Preferences;
