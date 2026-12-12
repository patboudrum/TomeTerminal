import { describe, expect, it } from 'vitest';
import { findByShortcut, type Command } from './command';
import { formatChord, isTextEntry, KEYMAP, matches, moduleChord, type KeyPress } from './keymap';

const press = (key: string, extra: Partial<KeyPress> = {}): KeyPress => ({
  key,
  code: '',
  ctrlKey: true,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...extra
});

const hits = (name: keyof typeof KEYMAP, event: KeyPress) =>
  KEYMAP[name].some((chord) => matches(chord, event));

describe('shortcuts', () => {
  it('needs Ctrl or Cmd, and never AltGr', () => {
    expect(hits('palette', press('k'))).toBe(true);
    expect(hits('palette', press('K', { ctrlKey: false, metaKey: true }))).toBe(true);
    expect(hits('palette', press('k', { ctrlKey: false }))).toBe(false);
    expect(hits('palette', press('k', { altKey: true }))).toBe(false);
  });

  it('distinguishes Shift', () => {
    expect(hits('undo', press('z'))).toBe(true);
    expect(hits('undo', press('Z', { shiftKey: true }))).toBe(false);
    expect(hits('redo', press('Z', { shiftKey: true }))).toBe(true);
    expect(hits('redo', press('y'))).toBe(true);
  });

  it('reads Tab from the physical key, as WebKitGTK does not name Shift+Tab', () => {
    expect(hits('nextTab', press('Tab', { code: 'Tab' }))).toBe(true);
    expect(hits('previousTab', press('Unidentified', { code: 'Tab', shiftKey: true }))).toBe(true);
  });

  it('reads digits from the physical key (AZERTY)', () => {
    expect(matches(moduleChord(3), press('"', { code: 'Digit3' }))).toBe(true);
    expect(matches(moduleChord(3), press('3', { code: 'Digit4' }))).toBe(false);
  });

  it('is formatted with the key names of the language', () => {
    const t = (key: string) => ({ 'key.ctrl': 'Ctrl', 'key.shift': 'Maj' })[key] ?? key;
    expect(formatChord(KEYMAP.redo[0]!, t)).toBe('Ctrl+Maj+Z');
    expect(formatChord(moduleChord(2), t)).toBe('Ctrl+2');
    expect(formatChord(KEYMAP.nextTab[0]!, t)).toBe('Ctrl+key.tab');
    expect(formatChord(KEYMAP.nextTab[1]!, t)).toBe('Ctrl+key.pageDown');
  });
});

describe('isTextEntry', () => {
  it.each([
    [{ tagName: 'INPUT', type: 'text' }, true],
    [{ tagName: 'INPUT', type: 'search' }, true],
    [{ tagName: 'TEXTAREA' }, true],
    [{ tagName: 'DIV', isContentEditable: true }, true],
    [{ tagName: 'INPUT', type: 'checkbox' }, false],
    [{ tagName: 'BUTTON' }, false],
    [null, false]
  ])('%j → %s', (target, expected) => {
    expect(isTextEntry(target)).toBe(expected);
  });
});

describe('findByShortcut', () => {
  const command = (id: string, extra: Partial<Command>): Command => ({
    id,
    group: 'edit',
    title: id,
    run: () => {},
    ...extra
  });
  const commands = [
    command('undo', { chords: KEYMAP.undo, yieldsToText: true }),
    command('palette', { chords: KEYMAP.palette })
  ];
  const field = { tagName: 'INPUT', type: 'text' };

  it('finds the command of a key press', () => {
    expect(findByShortcut(commands, press('z'), null)?.id).toBe('undo');
    expect(findByShortcut(commands, press('q'), null)).toBeUndefined();
  });

  it('leaves editing shortcuts to text fields, but not the others', () => {
    expect(findByShortcut(commands, press('z'), field)).toBeUndefined();
    expect(findByShortcut(commands, press('k'), field)?.id).toBe('palette');
  });
});
