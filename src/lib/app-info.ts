import { version } from '../../package.json';

/** Static identity of the application (never user-facing text: that goes through i18n from phase 1.2). */
export const APP_ID = 'io.github.patboudrum.TomeTerminal';
export const APP_NAME = 'Tome & Terminal';
export const APP_VERSION: string = version;

/** True when running inside the Tauri webview (false in a plain browser or in unit tests). */
export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}
