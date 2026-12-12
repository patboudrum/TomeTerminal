/**
 * What windows say to each other. The main window holds the shared state and does all the
 * writing: detached windows ask it to act, and mirror what it publishes.
 */
import type { Page, Roll } from '$lib/dice/history/store';
import type { Macro, MacroDraft } from '$lib/dice/macros/store';
import type { Description, Notice } from '$lib/history/undo.svelte';
import type { SettingsWarning } from '$lib/settings/preferences.svelte';
import type { Preferences } from '$lib/settings/settings';
import type { ModuleId } from '$lib/shell/modules';
import type { Deletion, TrashEntry } from '$lib/trash/trash';

export const REQUEST_EVENT = 'app:request';
export const REPLY_EVENT = 'app:reply';
export const STATE_EVENT = 'app:state';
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
  'trash.delete': Deletion;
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
  smoke: undefined;
}

export interface Snapshot {
  readonly choices: Preferences;
  readonly warning: SettingsWarning | null;
  readonly nextUndo?: Description;
  readonly nextRedo?: Description;
  readonly notice: Notice | null;
  readonly trash: readonly TrashEntry[] | null;
  readonly trashFailed: boolean;
  readonly roll: Roll | null;
  readonly history: Page | null;
  readonly historyFailed: boolean;
  readonly macros: readonly Macro[] | null;
  readonly macrosFailed: boolean;
}

export type PackedChanges = Readonly<Record<string, unknown>>;

// Messages are JSON, which drops `undefined`: here it means "back to the default".
export const packChanges = (changes: Preferences): PackedChanges =>
  Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, value ?? null]));

export const unpackChanges = (packed: PackedChanges): Preferences =>
  Object.fromEntries(
    Object.entries(packed).map(([key, value]) => [key, value ?? undefined])
  ) as Preferences;
