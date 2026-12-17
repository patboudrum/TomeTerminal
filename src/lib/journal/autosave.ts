/**
 * Saves what is being typed: after a pause, and at the latest every `maxDelay` of uninterrupted
 * typing. One save at a time, and a value that could not be saved is kept.
 */

export type SaveStatus = 'saved' | 'pending' | 'saving' | 'failed';

export interface AutosaveOptions {
  readonly delay?: number;
  readonly maxDelay?: number;
}

export function createAutosave<T>(
  save: (value: T) => Promise<void>,
  onStatus: (status: SaveStatus) => void,
  { delay = 800, maxDelay = 5000 }: AutosaveOptions = {}
) {
  let pending: { readonly value: T } | undefined;
  let running: Promise<boolean> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** When the oldest unsaved change must be written. */
  let deadline: number | undefined;

  function schedule(): void {
    clearTimeout(timer);
    deadline ??= Date.now() + maxDelay;
    timer = setTimeout(() => void start(), Math.max(0, Math.min(delay, deadline - Date.now())));
  }

  async function run(): Promise<boolean> {
    const job = pending;
    if (!job) return true;
    pending = undefined;
    deadline = undefined;
    onStatus('saving');
    try {
      await save(job.value);
    } catch (error) {
      console.error(error);
      // Unless something newer was typed meanwhile.
      pending ??= job;
      clearTimeout(timer);
      onStatus('failed');
      return false;
    }
    onStatus(pending ? 'pending' : 'saved');
    return true;
  }

  function start(): Promise<boolean> {
    clearTimeout(timer);
    running ??= run().then((done) => {
      running = undefined;
      // Typed during the save, and its timer already fired.
      if (done && pending) schedule();
      return done;
    });
    return running;
  }

  return {
    change(value: T): void {
      pending = { value };
      if (!running) onStatus('pending');
      schedule();
    },

    /** Saves now. False when something could not be saved. */
    async flush(): Promise<boolean> {
      while (running || pending) {
        if (!(await start())) return false;
      }
      return true;
    },

    /** True while something typed is not yet written. */
    dirty: () => pending !== undefined || running !== undefined,

    /** Gives up what was not saved. */
    discard(): void {
      clearTimeout(timer);
      pending = undefined;
      deadline = undefined;
      onStatus('saved');
    }
  };
}
