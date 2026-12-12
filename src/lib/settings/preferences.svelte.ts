/** The player's choices: applies them to the interface and remembers them. */
import { isTauri } from '$lib/app-info';
import { getLocale, setLocale } from '$lib/i18n';
import { getDensity, getSkin, setDensity, setSkin } from '$lib/skins';
import { tauriSettingsIO } from '$lib/storage/tauri';
import type { Preferences } from './settings';
import { createSettingsStore, type SettingsIO } from './store';

export type SettingsWarning = 'loadFailed' | 'invalid' | 'saveFailed';

// In a plain browser (`pnpm dev`) nothing is persisted.
const nowhere: SettingsIO = { load: async () => null, save: async () => {} };

const store = createSettingsStore(isTauri() ? tauriSettingsIO : nowhere);

let warning = $state<SettingsWarning | null>(null);

export function getSettingsWarning(): SettingsWarning | null {
  return warning;
}

/** Never throws: an unreadable setting must not keep the application from starting. */
export async function loadPreferences(): Promise<void> {
  try {
    const { preferences, invalid } = await store.load();
    if (preferences.locale) setLocale(preferences.locale);
    if (preferences.skin) setSkin(preferences.skin);
    if (preferences.density) setDensity(preferences.density);
    if (invalid) warning = 'invalid';
  } catch (error) {
    console.error(error);
    warning = 'loadFailed';
  }
}

function remember(changes: Preferences): void {
  // After a failed load nothing is written: keep saying why.
  if (warning === 'loadFailed') return;
  store.save(changes).then(
    // 'invalid' stays for the whole session: what the old file held is no longer in use.
    () => {
      if (warning === 'saveFailed') warning = null;
    },
    (error) => {
      console.error(error);
      warning = 'saveFailed';
    }
  );
}

export function chooseLocale(locale: string): void {
  setLocale(locale);
  remember({ locale: getLocale() });
}

export function chooseSkin(id: string): void {
  setSkin(id);
  remember({ skin: getSkin().id });
}

export function chooseDensity(density: string): void {
  setDensity(density);
  remember({ density: getDensity() });
}
