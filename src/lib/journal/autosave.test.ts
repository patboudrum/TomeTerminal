import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAutosave, type SaveStatus } from './autosave';

/** A save that resolves when told to. */
function setup() {
  const saved: string[] = [];
  const statuses: SaveStatus[] = [];
  let failures = 0;
  let gate: Promise<void> = Promise.resolve();
  const autosave = createAutosave<string>(
    async (value) => {
      await gate;
      if (failures-- > 0) throw new Error('disk full');
      saved.push(value);
    },
    (status) => statuses.push(status),
    { delay: 100, maxDelay: 300 }
  );
  return {
    autosave,
    saved,
    statuses,
    fail: (times = 1) => (failures = times),
    hold() {
      let release = () => {};
      gate = new Promise((resolve) => (release = resolve));
      return release;
    }
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('autosave', () => {
  it('saves the last value after a pause', async () => {
    const { autosave, saved, statuses } = setup();
    autosave.change('a');
    await vi.advanceTimersByTimeAsync(99);
    autosave.change('ab');
    await vi.advanceTimersByTimeAsync(99);
    expect(saved).toEqual([]);
    expect(autosave.dirty()).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(saved).toEqual(['ab']);
    expect(autosave.dirty()).toBe(false);
    expect(statuses.at(-1)).toBe('saved');
  });

  it('does not wait for a pause longer than the maximum', async () => {
    const { autosave, saved } = setup();
    for (let i = 1; i <= 10; i++) {
      autosave.change('x'.repeat(i));
      await vi.advanceTimersByTimeAsync(50);
    }
    expect(saved).toEqual(['xxxxxx']);
  });

  it('saves at once when flushed, and has nothing to do when clean', async () => {
    const { autosave, saved } = setup();
    expect(await autosave.flush()).toBe(true);
    autosave.change('a');
    expect(await autosave.flush()).toBe(true);
    expect(saved).toEqual(['a']);
  });

  it('writes what was typed during a save afterwards', async () => {
    const { autosave, saved, hold } = setup();
    const release = hold();
    autosave.change('a');
    await vi.advanceTimersByTimeAsync(100);
    autosave.change('ab');
    // Its timer fires while the first save is still running.
    await vi.advanceTimersByTimeAsync(200);
    expect(saved).toEqual([]);
    release();
    await vi.advanceTimersByTimeAsync(100);
    expect(saved).toEqual(['a', 'ab']);
  });

  it('flushes past a running save', async () => {
    const { autosave, saved, hold } = setup();
    const release = hold();
    autosave.change('a');
    await vi.advanceTimersByTimeAsync(100);
    autosave.change('ab');
    const done = autosave.flush();
    release();
    expect(await done).toBe(true);
    expect(saved).toEqual(['a', 'ab']);
  });

  it('keeps what could not be saved and tries again', async () => {
    const { autosave, saved, statuses, fail } = setup();
    fail();
    autosave.change('a');
    await vi.advanceTimersByTimeAsync(100);
    expect(statuses.at(-1)).toBe('failed');
    expect(autosave.dirty()).toBe(true);
    // No retry loop by itself.
    await vi.advanceTimersByTimeAsync(10_000);
    expect(saved).toEqual([]);
    expect(await autosave.flush()).toBe(true);
    expect(saved).toEqual(['a']);
  });

  it('says when a flush fails, and keeps the newest value', async () => {
    const { autosave, saved, fail, hold } = setup();
    const release = hold();
    fail();
    autosave.change('a');
    await vi.advanceTimersByTimeAsync(100);
    autosave.change('ab');
    const done = autosave.flush();
    release();
    expect(await done).toBe(false);
    expect(await autosave.flush()).toBe(true);
    expect(saved).toEqual(['ab']);
  });

  it('can give up what was not saved', async () => {
    const { autosave, saved } = setup();
    autosave.change('a');
    autosave.discard();
    await vi.advanceTimersByTimeAsync(1000);
    expect(saved).toEqual([]);
    expect(autosave.dirty()).toBe(false);
  });
});
