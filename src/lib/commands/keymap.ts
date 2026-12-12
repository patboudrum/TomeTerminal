/**
 * Keyboard shortcuts. Every chord includes Ctrl (or Cmd). Letters are matched by the character
 * typed, digits by the physical key so that they work on AZERTY, where they need Shift.
 * Tab is matched by the physical key too: WebKitGTK reports Shift+Tab as `Unidentified`.
 */
import type { MessageKey } from '$lib/i18n';

export interface Chord {
  /** Character, as `KeyboardEvent.key` (case ignored). */
  readonly key?: string;
  /** Physical key, as `KeyboardEvent.code`; used instead of `key`. */
  readonly code?: string;
  readonly shift?: boolean;
}

export interface KeyPress {
  readonly key: string;
  readonly code: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
}

export const KEYMAP = {
  palette: [{ key: 'k' }],
  undo: [{ key: 'z' }],
  redo: [{ key: 'z', shift: true }, { key: 'y' }],
  closeTab: [{ key: 'w' }],
  nextTab: [{ code: 'Tab' }, { key: 'PageDown' }],
  previousTab: [{ code: 'Tab', shift: true }, { key: 'PageUp' }],
  settings: [{ key: ',' }],
  textBigger: [{ key: '+' }, { key: '=' }, { key: '+', shift: true }],
  textSmaller: [{ key: '-' }],
  textReset: [{ code: 'Digit0' }]
} satisfies Record<string, readonly Chord[]>;

export type ShortcutName = keyof typeof KEYMAP;

/** Ctrl+1 to Ctrl+8 open the modules in the order of the icon rail. */
export const moduleChord = (position: number): Chord => ({ code: `Digit${position}` });

export function matches(chord: Chord, press: KeyPress): boolean {
  // AltGr reads as Ctrl+Alt on Windows: it types characters, it is never a shortcut.
  if (!(press.ctrlKey || press.metaKey) || press.altKey) return false;
  if (press.shiftKey !== (chord.shift ?? false)) return false;
  if (chord.code) return press.code === chord.code;
  return press.key.toLowerCase() === chord.key?.toLowerCase();
}

/** Keys and codes whose name is translated. */
const KEY_NAMES: Readonly<Record<string, MessageKey>> = {
  Tab: 'key.tab',
  PageUp: 'key.pageUp',
  PageDown: 'key.pageDown'
};

/** As shown to the player, e.g. `Ctrl+Maj+Z`. */
export function formatChord(chord: Chord, t: (key: MessageKey) => string): string {
  const raw = chord.key ?? chord.code?.replace('Digit', '') ?? '';
  const translated = KEY_NAMES[raw];
  const name = translated ? t(translated) : raw.toUpperCase();
  return [t('key.ctrl'), ...(chord.shift ? [t('key.shift')] : []), name].join('+');
}

interface Target {
  readonly tagName?: string;
  readonly type?: string;
  readonly isContentEditable?: boolean;
}

const NON_TEXT_INPUTS = new Set(['button', 'checkbox', 'radio', 'range', 'submit', 'reset']);

/** True where the browser's own editing shortcuts must be left alone. */
export function isTextEntry(target: Target | null): boolean {
  if (!target) return false;
  if (target.isContentEditable || target.tagName === 'TEXTAREA') return true;
  return target.tagName === 'INPUT' && !NON_TEXT_INPUTS.has(target.type ?? 'text');
}
