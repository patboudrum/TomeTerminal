/**
 * The latest consultation of the application, and what is typed on the screen. The entry is shared
 * state: the main window holds it, so that it survives a module moving between windows.
 */
import { getLocale } from '$lib/i18n';
import { isDetached, tellMain } from '$lib/windows/client';
import { consult, inspire } from '../entry';
import { recordEntry } from '../history/service.svelte';
import type { Likelihood, MeaningOracle, OracleEntry } from '../types';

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

export function askQuestion(question: string, likelihood: Likelihood): void {
  keep(consult(question, likelihood, getLocale()));
}

export function drawWords(question: string, oracle: MeaningOracle): void {
  keep(inspire(question, oracle, getLocale()));
}
