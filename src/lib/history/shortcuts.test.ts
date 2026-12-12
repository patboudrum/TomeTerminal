import { describe, expect, it } from 'vitest';
import { historyShortcut } from './shortcuts';

const press = (key: string, extra = {}) => ({
  key,
  ctrlKey: true,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...extra
});

describe('historyShortcut', () => {
  it.each([
    [press('z'), 'undo'],
    [press('z', { ctrlKey: false, metaKey: true }), 'undo'],
    [press('Z', { shiftKey: true }), 'redo'],
    [press('y'), 'redo'],
    [press('z', { ctrlKey: false }), null],
    [press('z', { altKey: true }), null],
    [press('a'), null]
  ])('reads %j as %s', (event, expected) => {
    expect(historyShortcut(event, null)).toBe(expected);
  });

  it.each([
    [{ tagName: 'INPUT', type: 'text' }, null],
    [{ tagName: 'TEXTAREA' }, null],
    [{ tagName: 'DIV', isContentEditable: true }, null],
    [{ tagName: 'INPUT', type: 'checkbox' }, 'undo'],
    [{ tagName: 'BUTTON' }, 'undo']
  ])('leaves text fields alone (%j)', (target, expected) => {
    expect(historyShortcut(press('z'), target)).toBe(expected);
  });
});
