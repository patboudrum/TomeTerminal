/** The AI assistant as the screens see it: the last report, and the way to ask again. */
import { isTauri } from '$lib/app-info';
import { getChoices } from '$lib/settings/preferences.svelte';
import { tauriAi } from '$lib/storage/tauri';
import type { AiChoices } from './providers';
import { createRefresh, providerFor } from './refresh';
import type { AiProvider, Report } from './types';

let report = $state.raw<Report>({ status: 'off' });

export function getReport(): Report {
  return report;
}

function aiChoices(): AiChoices {
  const { aiEnabled, aiProvider, aiUrl, aiOpenAiUrl } = getChoices();
  return { enabled: aiEnabled, provider: aiProvider, ollamaUrl: aiUrl, openAiUrl: aiOpenAiUrl };
}

/** The provider the settings describe, to talk to; `null` when the assistant is off or its address is wrong. */
export function currentProvider(): AiProvider | null {
  const choices = aiChoices();
  if (!choices.enabled) return null;
  const made = providerFor(choices, tauriAi, isTauri());
  return 'provider' in made ? made.provider : null;
}

/** Asks the provider again (and nothing at all while the assistant is off). */
export const refreshAi = createRefresh({
  choices: aiChoices,
  available: isTauri,
  transport: tauriAi,
  publish: (next) => {
    report = next;
  }
});
