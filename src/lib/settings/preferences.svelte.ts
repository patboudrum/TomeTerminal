/** The player's choices: applies them to the interface and remembers them. */
import { isTauri } from '$lib/app-info';
import { setLocale, systemLocale } from '$lib/i18n';
import { DEFAULT_SKIN_ID, setAnimations, setDensity, setFontScale, setSkin } from '$lib/skins';
import { tauriSettingsIO } from '$lib/storage/tauri';
import { isDetached, tellMain } from '$lib/windows/client';
import { packChanges } from '$lib/windows/protocol';
import type { Preferences } from './settings';
import { createSettingsStore, type SettingsIO } from './store';

export type SettingsWarning = 'loadFailed' | 'invalid' | 'saveFailed';

// In a plain browser (`pnpm dev`) nothing is persisted.
const nowhere: SettingsIO = { load: async () => null, save: async () => {} };

const store = createSettingsStore(isTauri() ? tauriSettingsIO : nowhere);

let warning = $state<SettingsWarning | null>(null);
let choices = $state.raw<Preferences>({});

export function getSettingsWarning(): SettingsWarning | null {
  return warning;
}

/** What the player chose; an absent value means the default. */
export function getChoices(): Preferences {
  return choices;
}

function apply({ locale, skin, density, fontScale, animations }: Preferences): void {
  setLocale(locale ?? systemLocale());
  setSkin(skin ?? DEFAULT_SKIN_ID);
  setDensity(density ?? 'standard');
  setFontScale(fontScale ?? 1);
  setAnimations(animations ?? true);
}

/** Never throws: an unreadable setting must not keep the application from starting. */
export async function loadPreferences(): Promise<void> {
  try {
    const { preferences, invalid } = await store.load();
    choices = preferences;
    apply(choices);
    if (invalid) warning = 'invalid';
  } catch (error) {
    console.error(error);
    warning = 'loadFailed';
  }
}

/** Applies at once; resolves when the file is written. A failure shows as a warning. */
export async function choose(changes: Preferences): Promise<void> {
  choices = { ...choices, ...changes };
  apply(choices);
  // Only the main window writes the file.
  if (isDetached()) return tellMain('choose', packChanges(changes));
  // After a failed load nothing is written: keep saying why.
  if (warning === 'loadFailed') return;
  try {
    await store.save(changes);
    // 'invalid' stays for the whole session: what the old file held is no longer in use.
    if (warning === 'saveFailed') warning = null;
  } catch (error) {
    console.error(error);
    warning = 'saveFailed';
  }
}

/** In a detached window: takes the choices held by the main one. */
export function mirrorPreferences(next: Preferences, nextWarning: SettingsWarning | null): void {
  choices = next;
  warning = nextWarning;
  apply(choices);
}
