/**
 * The keys of the editor, for the page layers and the panel alike. Ctrl+Z here is the editor's
 * own history, not the application's: the caller stops the event when this says it took it.
 */
import { KEYMAP, matches, type KeyPress } from '$lib/commands/keymap';

/** What the keys ask of the editor. */
export interface KeyTarget {
  undo(): void;
  redo(): void;
  copy(): void;
  paste(page: number): void;
  selectPage(page: number): void;
  clearSelection(): void;
  cancelDrag(): void;
  remove(): void;
  nudge(dx: number, dy: number): void;
  readonly dragging: boolean;
  readonly selection: ReadonlySet<string>;
}

export interface EditorKey extends KeyPress {
  readonly shiftKey: boolean;
}

/** Points an arrow key moves a zone by, and with Shift. */
export const NUDGE = 1;
export const NUDGE_FAR = 10;

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1]
};

/**
 * Does what the key asks; says whether it did, so that the caller can keep the event from the
 * rest of the application. `page` is the page the key was pressed on, when there is one.
 */
export function editorKey(press: EditorKey, editor: KeyTarget, page: number | undefined): boolean {
  if (KEYMAP.undo.some((chord) => matches(chord, press))) editor.undo();
  else if (KEYMAP.redo.some((chord) => matches(chord, press))) editor.redo();
  else if (matches({ key: 'c' }, press)) editor.copy();
  else if (page !== undefined && matches({ key: 'v' }, press)) editor.paste(page);
  else if (page !== undefined && matches({ key: 'a' }, press)) editor.selectPage(page);
  else if (press.ctrlKey || press.metaKey || press.altKey) return false;
  else if (press.key === 'Escape') {
    if (editor.dragging) editor.cancelDrag();
    else if (editor.selection.size > 0) editor.clearSelection();
    else return false;
  } else if (press.key === 'Delete' || press.key === 'Backspace') {
    if (editor.selection.size === 0) return false;
    editor.remove();
  } else if (press.key in ARROWS) {
    if (editor.selection.size === 0) return false;
    const [x, y] = ARROWS[press.key]!;
    const step = press.shiftKey ? NUDGE_FAR : NUDGE;
    editor.nudge(x * step, y * step);
  } else return false;
  return true;
}
