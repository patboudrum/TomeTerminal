/**
 * The steps of one editing session: snapshots of an immutable value, so that going back is
 * taking the one before. Changes made one after the other on the same thing (the arrow keys
 * nudging a zone) share a `key` and make a single step.
 */
export function createSnapshots<T>(initial: T, limit = 200) {
  const past: T[] = [];
  let present = initial;
  let presentKey: string | undefined;
  let future: T[] = [];
  let saved = initial;

  return {
    get current(): T {
      return present;
    },
    get canUndo(): boolean {
      return past.length > 0;
    },
    get canRedo(): boolean {
      return future.length > 0;
    },
    /** Whether what is current is not what was last saved. */
    get dirty(): boolean {
      return present !== saved;
    },
    /** A new state; the same one as the current does not make a step. */
    commit(next: T, key?: string): void {
      if (next === present) return;
      future = [];
      if (key === undefined || key !== presentKey) {
        past.push(present);
        if (past.length > limit) past.shift();
      }
      present = next;
      presentKey = key;
    },
    undo(): T | undefined {
      const before = past.pop();
      if (before === undefined) return undefined;
      future.push(present);
      present = before;
      presentKey = undefined;
      return present;
    },
    redo(): T | undefined {
      const after = future.pop();
      if (after === undefined) return undefined;
      past.push(present);
      present = after;
      presentKey = undefined;
      return present;
    },
    /** What is current is now what is kept. */
    markSaved(state: T = present): void {
      saved = state;
    }
  };
}

export type Snapshots<T> = ReturnType<typeof createSnapshots<T>>;
