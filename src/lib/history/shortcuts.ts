export interface KeyPress {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
}

interface Target {
  readonly tagName?: string;
  readonly type?: string;
  readonly isContentEditable?: boolean;
}

const NON_TEXT_INPUTS = new Set(['button', 'checkbox', 'radio', 'range', 'submit', 'reset']);

// Text fields keep their own undo.
function isTextEntry(target: Target | null): boolean {
  if (!target) return false;
  if (target.isContentEditable || target.tagName === 'TEXTAREA') return true;
  return target.tagName === 'INPUT' && !NON_TEXT_INPUTS.has(target.type ?? 'text');
}

/** Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y outside text fields. */
export function historyShortcut(press: KeyPress, target: Target | null): 'undo' | 'redo' | null {
  if (!(press.ctrlKey || press.metaKey) || press.altKey || isTextEntry(target)) return null;
  const key = press.key.toLowerCase();
  if (key === 'z') return press.shiftKey ? 'redo' : 'undo';
  return key === 'y' && !press.shiftKey ? 'redo' : null;
}
