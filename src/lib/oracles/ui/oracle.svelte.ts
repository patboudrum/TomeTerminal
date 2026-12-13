/**
 * The latest consultation of the application, and what is typed on the screen. The entry is shared
 * state: the main window holds it, so that it survives a module moving between windows.
 */
import { getCurrentCampaign, setCampaignTension } from '$lib/campaigns/service.svelte';
import { createDie } from '$lib/dice';
import { getLocale } from '$lib/i18n';
import { choose, getChoices } from '$lib/settings/preferences.svelte';
import { isDetached, tellMain } from '$lib/windows/client';
import { builtinPack } from '../builtin';
import { consult, drawFocus, generate, inspire } from '../entry';
import { recordEntry } from '../history/service.svelte';
import type { OraclePack } from '../pack';
import { getPacks } from '../packs/service.svelte';
import { getSceneItems } from '../scene/service.svelte';
import type { Likelihood, MeaningOracle, OracleEntry, SceneKind } from '../types';
import { tensionLevel } from '../yes-no';

/** Kept while moving from one module to another. */
export const oracleForm = $state<{ question: string; likelihood: Likelihood }>({
  question: '',
  likelihood: 'even'
});

let last = $state.raw<OracleEntry | null>(null);

export function getLastEntry(): OracleEntry | null {
  return last;
}

/** Takes the entry made elsewhere; the same one arriving again changes nothing. */
export function showEntry(entry: OracleEntry | null): void {
  if (entry?.id !== last?.id) last = entry;
}

function keep(entry: OracleEntry): void {
  last = entry;
  // Only the main window writes the history.
  if (isDetached()) void tellMain('oracle.ask', entry);
  else void recordEntry(entry);
}

/** The tension of the current campaign, else the one set outside campaigns. */
export function currentTension(): number {
  const campaign = getCurrentCampaign();
  return tensionLevel(campaign ? campaign.tension : getChoices().tension);
}

export function setTension(level: number): Promise<void> {
  const campaign = getCurrentCampaign();
  if (campaign) return setCampaignTension(campaign.id, level);
  return choose({ tension: level || undefined });
}

export function askQuestion(question: string, likelihood: Likelihood): void {
  const scene = { tension: currentTension(), items: getSceneItems() ?? [] };
  keep(consult(question, likelihood, getLocale(), createDie(), scene));
}

export function drawWords(question: string, oracle: MeaningOracle): void {
  keep(inspire(question, oracle, getLocale()));
}

export function drawFromScene(question: string, kind: SceneKind): void {
  const entry = drawFocus(question, kind, getSceneItems() ?? []);
  if (entry) keep(entry);
}

/** The built-in pack in the current language, then the imported ones. */
export const getAllPacks = (): readonly OraclePack[] => [
  builtinPack(getLocale()),
  ...(getPacks() ?? [])
];

export function runGenerator(packId: string, generatorId: string): void {
  const pack = getAllPacks().find(({ id }) => id === packId);
  const generator = pack?.generators.find(({ id }) => id === generatorId);
  if (pack && generator) keep(generate(oracleForm.question, pack, generator));
}
