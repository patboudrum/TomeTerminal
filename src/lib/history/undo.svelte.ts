/** The application's single undo history, with what the status bar says about it. */
import type { MessageKey, MessageValues } from '$lib/i18n';
import { isDetached, tellMain } from '$lib/windows/client';
import { ActionFailed, createHistory, type Action } from './history';

/** Translated when shown, so that it follows the language. */
export interface Description {
  readonly key: MessageKey;
  readonly values: MessageValues;
}

export interface Notice {
  readonly outcome: 'undone' | 'redone' | 'undoFailed' | 'redoFailed';
  readonly action: Description;
}

const NOTICE_DURATION = 5000;

let version = $state(0);
let notice = $state.raw<Notice | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;

const history = createHistory<Description>(100, () => version++);

interface Next {
  readonly nextUndo?: Description;
  readonly nextRedo?: Description;
}

/** Set in a detached window, which has no history of its own. */
let mirrored = $state.raw<Next | null>(null);

function announce(next: Notice | null): void {
  clearTimeout(timer);
  notice = next;
  if (next) timer = setTimeout(() => (notice = null), NOTICE_DURATION);
}

async function run(direction: 'undo' | 'redo'): Promise<void> {
  try {
    const action = await history[direction]();
    const outcome = direction === 'undo' ? 'undone' : 'redone';
    if (action) announce({ outcome, action: action.description });
  } catch (error) {
    console.error(error);
    if (error instanceof ActionFailed) {
      const action = (error as ActionFailed<Description>).action.description;
      announce({ outcome: `${direction}Failed`, action });
    }
  }
}

export const undo = () => (isDetached() ? tellMain('undo') : run('undo'));
export const redo = () => (isDetached() ? tellMain('redo') : run('redo'));

export function record(action: Action<Description>): void {
  announce(null);
  history.record(action);
}

export function forget(subject: string): void {
  history.forget(subject);
}

export function clearHistory(): void {
  announce(null);
  history.clear();
}

export function getNotice(): Notice | null {
  return notice;
}

export function getNextUndo(): Description | undefined {
  void version;
  return mirrored ? mirrored.nextUndo : history.nextUndo()?.description;
}

export function getNextRedo(): Description | undefined {
  void version;
  return mirrored ? mirrored.nextRedo : history.nextRedo()?.description;
}

/** In a detached window: shows what the main window's history holds. */
export function mirrorHistory(state: Next & { readonly notice: Notice | null }): void {
  mirrored = { nextUndo: state.nextUndo, nextRedo: state.nextRedo };
  notice = state.notice;
}
