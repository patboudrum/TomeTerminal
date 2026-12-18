/**
 * What the template editor has not saved yet, for closing the application to ask for (the
 * journal does the same): nothing typed or drawn is lost by quitting.
 */
let pending: (() => Promise<boolean>) | null = null;

/** Registers what saves the editor on screen; `null` when there is none. */
export function setPendingSave(save: (() => Promise<boolean>) | null): void {
  pending = save;
}

/** Saves what the editor holds; false when it could not be saved. */
export const flushEditor = (): Promise<boolean> => (pending ? pending() : Promise.resolve(true));
