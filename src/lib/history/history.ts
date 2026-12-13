/** Something already done that can be reverted and done again. */
export interface Action<D = unknown> {
  /** For display; the history itself does not read it. */
  readonly description: D;
  /** What the action is about, so that it can be forgotten if that thing is gone for good. */
  readonly subject?: string;
  /** What the subject belongs to (a campaign): forgetting it forgets the action too. */
  readonly scope?: string;
  undo(): Promise<void>;
  redo(): Promise<void>;
}

export class ActionFailed<D> extends Error {
  constructor(
    readonly action: Action<D>,
    cause: unknown
  ) {
    super('Action could not be reverted or repeated', { cause });
    this.name = 'ActionFailed';
  }
}

/** Undo and redo stacks of the running application (not persisted). */
export function createHistory<D = unknown>(limit = 100, onChange: () => void = () => {}) {
  let done: Action<D>[] = [];
  let undone: Action<D>[] = [];
  let queue: Promise<unknown> = Promise.resolve();

  // Operations run one at a time: a repeated Ctrl+Z must not overlap the previous one.
  function serial<T>(operation: () => Promise<T>): Promise<T> {
    const result = queue.then(operation);
    queue = result.catch(() => undefined);
    return result;
  }

  // A failed action is dropped: the state it expects no longer exists.
  async function step(direction: 'undo' | 'redo'): Promise<Action<D> | undefined> {
    const action = (direction === 'undo' ? done : undone).pop();
    if (!action) return undefined;
    try {
      await action[direction]();
    } catch (error) {
      onChange();
      throw new ActionFailed(action, error);
    }
    (direction === 'undo' ? undone : done).push(action);
    onChange();
    return action;
  }

  return {
    record(action: Action<D>): void {
      done.push(action);
      if (done.length > limit) done.shift();
      undone = [];
      onChange();
    },
    undo: () => serial(() => step('undo')),
    redo: () => serial(() => step('redo')),
    forget(subject: string): void {
      const keeps = (action: Action<D>) => action.subject !== subject && action.scope !== subject;
      done = done.filter(keeps);
      undone = undone.filter(keeps);
      onChange();
    },
    clear(): void {
      done = [];
      undone = [];
      onChange();
    },
    nextUndo: (): Action<D> | undefined => done.at(-1),
    nextRedo: (): Action<D> | undefined => undone.at(-1)
  };
}
