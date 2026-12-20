import { describe, expect, it } from 'vitest';
import { createChunkQueue } from './queue';

const read = async (iterable: AsyncIterable<string>) => {
  const found: string[] = [];
  for await (const item of iterable) found.push(item);
  return found;
};

describe('createChunkQueue', () => {
  it('gives the pieces in the order they came, then ends', async () => {
    const queue = createChunkQueue();
    queue.push('a');
    queue.push('b');
    queue.end();
    expect(await read(queue.chunks)).toEqual(['a', 'b']);
  });

  it('waits for pieces that have not come yet', async () => {
    const queue = createChunkQueue();
    const reading = read(queue.chunks);
    await Promise.resolve();
    queue.push('a');
    await new Promise((resolve) => setTimeout(resolve, 5));
    queue.push('b');
    queue.end();
    expect(await reading).toEqual(['a', 'b']);
  });

  it('throws what it was given, after the pieces that came before', async () => {
    const queue = createChunkQueue();
    queue.push('a');
    queue.fail(new Error('boom'));
    const seen: string[] = [];
    await expect(
      (async () => {
        for await (const piece of queue.chunks) seen.push(piece);
      })()
    ).rejects.toThrow('boom');
    expect(seen).toEqual(['a']);
  });

  it('wakes a reader that was waiting when it fails or ends', async () => {
    const failing = createChunkQueue();
    const reading = read(failing.chunks);
    await Promise.resolve();
    failing.fail('offline');
    await expect(reading).rejects.toBe('offline');
    const ending = createChunkQueue();
    const waiting = read(ending.chunks);
    await Promise.resolve();
    ending.end();
    expect(await waiting).toEqual([]);
  });

  it('ignores what comes after the end, or after a failure', async () => {
    const queue = createChunkQueue();
    queue.push('a');
    queue.end();
    queue.push('late');
    queue.fail('late');
    expect(await read(queue.chunks)).toEqual(['a']);
    const failed = createChunkQueue();
    failed.fail('first');
    failed.fail('second');
    await expect(read(failed.chunks)).rejects.toBe('first');
  });
});
