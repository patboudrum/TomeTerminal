/** Feeds `buildCommands` with the live state of the application. */
import { getMacros } from '$lib/dice/macros/service.svelte';
import { getNextRedo, getNextUndo, redo, undo } from '$lib/history/undo.svelte';
import { getLocale, languageName, LOCALES, t } from '$lib/i18n';
import { choose, getChoices } from '$lib/settings/preferences.svelte';
import {
  FONT_SCALES,
  getAnimations,
  getDensity,
  getFontScale,
  getSkin,
  skinName,
  SKINS
} from '$lib/skins';
import { getTables } from '$lib/tables/library/service.svelte';
import { filterByTags, sortTables } from '$lib/tables/library/view';
import { buildCommands, type CommandContext } from './app-commands';
import type { Command } from './command';

type ShellActions = Pick<
  CommandContext,
  | 'tabs'
  | 'active'
  | 'windows'
  | 'openModule'
  | 'rollNotation'
  | 'drawTable'
  | 'consultOracle'
  | 'suggestWords'
  | 'closeTab'
  | 'cycleTab'
>;

/** Call from a `$derived`: every piece of state read here is reactive. */
export function currentCommands(shell: ShellActions): Command[] {
  const locale = getLocale();
  const nextUndo = getNextUndo();
  const nextRedo = getNextRedo();
  return buildCommands({
    ...shell,
    t,
    macros: getMacros() ?? [],
    // Only the tables of the checked tags, as on their screen.
    tables: sortTables(filterByTags(getTables() ?? [], getChoices().tableTags ?? []), locale).map(
      ({ table }) => table
    ),
    nextUndo: nextUndo && t(nextUndo.key, nextUndo.values),
    nextRedo: nextRedo && t(nextRedo.key, nextRedo.values),
    skins: SKINS.map((skin) => ({ id: skin.id, name: skinName(skin, locale) })),
    skin: getSkin().id,
    languages: LOCALES.map((id) => ({ id, name: languageName(id) })),
    language: locale,
    tableMode: getDensity() === 'table',
    animations: getAnimations(),
    textSizes: FONT_SCALES,
    textSize: getFontScale(),
    undo,
    redo,
    choose
  });
}
