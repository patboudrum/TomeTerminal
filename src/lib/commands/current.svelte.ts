/** Feeds `buildCommands` with the live state of the application. */
import { getCampaigns, getCurrentCampaign } from '$lib/campaigns/service.svelte';
import { allScenes } from '$lib/campaigns/story';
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
import { getSceneItems } from '$lib/oracles/scene/service.svelte';
import { getAllPacks } from '$lib/oracles/ui/oracle.svelte';
import { SCENE_KINDS } from '$lib/oracles/types';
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
  | 'drawFromScene'
  | 'runGenerator'
  | 'openCampaign'
  | 'openScene'
  | 'openElements'
  | 'openMedia'
  | 'newJournalEntry'
  | 'closeTab'
  | 'cycleTab'
>;

/** Call from a `$derived`: every piece of state read here is reactive. */
export function currentCommands(shell: ShellActions): Command[] {
  const locale = getLocale();
  const nextUndo = getNextUndo();
  const nextRedo = getNextRedo();
  const campaign = getCurrentCampaign();
  return buildCommands({
    ...shell,
    t,
    macros: getMacros() ?? [],
    inCampaign: campaign !== undefined,
    campaigns: (getCampaigns() ?? []).filter(
      ({ id, archived }) => id !== getChoices().campaignId && !archived
    ),
    scenes: (campaign ? allScenes(campaign) : [])
      .filter(({ scene }) => scene.id !== campaign?.currentSceneId)
      .map(({ scene, session }) => ({ id: scene.id, name: scene.name, session: session.name })),
    generators: getAllPacks().flatMap((pack, index) =>
      pack.generators.map(({ id, name }) => ({
        packId: pack.id,
        id,
        name,
        ...(index > 0 && { pack: pack.name })
      }))
    ),
    sceneKinds: SCENE_KINDS.filter((kind) =>
      getSceneItems()?.some((item) => item.kind === kind && item.active)
    ),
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
