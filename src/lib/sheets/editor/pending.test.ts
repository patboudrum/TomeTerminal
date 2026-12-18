import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushEditor, setPendingSave } from './pending';

afterEach(() => setPendingSave(null));

describe('pending editor save', () => {
  it('has nothing to save without an editor', async () => {
    expect(await flushEditor()).toBe(true);
  });

  it('asks the editor on screen, and says what it answered', async () => {
    const save = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    setPendingSave(save);
    expect(await flushEditor()).toBe(false);
    expect(await flushEditor()).toBe(true);
    setPendingSave(null);
    expect(await flushEditor()).toBe(true);
    expect(save).toHaveBeenCalledTimes(2);
  });
});
