import { describe, expect, it, vi } from 'vitest';
import { editorKey, NUDGE_FAR, type EditorKey, type KeyTarget } from './keys';

const press = (key: string, over: Partial<EditorKey> = {}): EditorKey => ({
  key,
  code: key,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...over
});
const ctrl = (key: string, over: Partial<EditorKey> = {}) => press(key, { ctrlKey: true, ...over });

function target(selected = 1, dragging = false) {
  return {
    undo: vi.fn(),
    redo: vi.fn(),
    copy: vi.fn(),
    paste: vi.fn(),
    selectPage: vi.fn(),
    clearSelection: vi.fn(),
    cancelDrag: vi.fn(),
    remove: vi.fn(),
    nudge: vi.fn(),
    dragging,
    selection: new Set(Array.from({ length: selected }, (_, n) => `z${n}`))
  } satisfies KeyTarget;
}

describe('editor keys', () => {
  it('undoes and redoes with the usual chords', () => {
    const editor = target();
    expect(editorKey(ctrl('z'), editor, 0)).toBe(true);
    expect(editorKey(ctrl('z', { shiftKey: true }), editor, 0)).toBe(true);
    expect(editorKey(ctrl('y'), editor, undefined)).toBe(true);
    expect(editor.undo).toHaveBeenCalledTimes(1);
    expect(editor.redo).toHaveBeenCalledTimes(2);
  });

  it('copies anywhere, and pastes and selects on the page the key was pressed on', () => {
    const editor = target();
    expect(editorKey(ctrl('c'), editor, undefined)).toBe(true);
    expect(editorKey(ctrl('v'), editor, 2)).toBe(true);
    expect(editorKey(ctrl('a'), editor, 3)).toBe(true);
    expect(editor.copy).toHaveBeenCalled();
    expect(editor.paste).toHaveBeenCalledWith(2);
    expect(editor.selectPage).toHaveBeenCalledWith(3);
    expect(editorKey(ctrl('v'), editor, undefined)).toBe(false);
    expect(editorKey(ctrl('a'), editor, undefined)).toBe(false);
  });

  it('leaves the other chords to the application', () => {
    const editor = target();
    expect(editorKey(ctrl('k'), editor, 0)).toBe(false);
    expect(editorKey(ctrl('ArrowLeft'), editor, 0)).toBe(false);
    expect(editorKey(press('z', { altKey: true }), editor, 0)).toBe(false);
    expect(editorKey(press('x'), editor, 0)).toBe(false);
    expect(editor.nudge).not.toHaveBeenCalled();
  });

  it('nudges by a point, or ten with Shift, only when something is selected', () => {
    const editor = target();
    editorKey(press('ArrowLeft'), editor, 0);
    editorKey(press('ArrowDown', { shiftKey: true }), editor, 0);
    editorKey(press('ArrowUp'), editor, 0);
    editorKey(press('ArrowRight'), editor, 0);
    expect(editor.nudge.mock.calls).toEqual([
      [-1, 0],
      [0, NUDGE_FAR],
      [0, -1],
      [1, 0]
    ]);
    const none = target(0);
    expect(editorKey(press('ArrowLeft'), none, 0)).toBe(false);
    expect(none.nudge).not.toHaveBeenCalled();
  });

  it('deletes what is selected', () => {
    const editor = target();
    expect(editorKey(press('Delete'), editor, 0)).toBe(true);
    expect(editorKey(press('Backspace'), editor, 0)).toBe(true);
    expect(editor.remove).toHaveBeenCalledTimes(2);
    const none = target(0);
    expect(editorKey(press('Delete'), none, 0)).toBe(false);
  });

  it('gives up a drag first, then the selection, then lets Escape go', () => {
    const dragging = target(2, true);
    expect(editorKey(press('Escape'), dragging, 0)).toBe(true);
    expect(dragging.cancelDrag).toHaveBeenCalled();
    expect(dragging.clearSelection).not.toHaveBeenCalled();
    const selected = target(1);
    expect(editorKey(press('Escape'), selected, 0)).toBe(true);
    expect(selected.clearSelection).toHaveBeenCalled();
    expect(editorKey(press('Escape'), target(0), 0)).toBe(false);
  });
});
