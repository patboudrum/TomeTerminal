/** The AI assistant as the screens see it: the last report, and the way to ask again. */
import { isTauri } from '$lib/app-info';
import { getChoices } from '$lib/settings/preferences.svelte';
import { tauriAiGet } from '$lib/storage/tauri';
import { createRefresh } from './refresh';
import type { Report } from './types';

let report = $state.raw<Report>({ status: 'off' });

export function getReport(): Report {
  return report;
}

/** Asks the provider again (and nothing at all while the assistant is off). */
export const refreshAi = createRefresh({
  choices: () => {
    const { aiEnabled, aiUrl } = getChoices();
    return { enabled: aiEnabled, url: aiUrl };
  },
  available: isTauri,
  get: tauriAiGet,
  publish: (next) => {
    report = next;
  }
});
