import { describe, expect, it, vi } from 'vitest';
import { createCaller, createResponder, type Handlers } from './remote';

/** A caller and a responder joined directly. */
function link(handlers: Handlers) {
  const respond = createResponder(handlers, async (to, reply) => {
    expect(to).toBe('detached-dice');
    caller.receive(reply);
  });
  const caller = createCaller('detached-dice', respond);
  return caller;
}

describe('window messages', () => {
  it('runs the operation with its argument and resolves once it is done', async () => {
    const done: string[] = [];
    const caller = link({
      open: async (id: string) => {
        await Promise.resolve();
        done.push(id);
      }
    });
    await caller.call('open', 'tables');
    expect(done).toEqual(['tables']);
  });

  it('matches replies to their request', async () => {
    let release = () => {};
    const caller = link({
      slow: () => new Promise<void>((resolve) => (release = resolve)),
      fast: () => {}
    });
    let slowDone = false;
    const slow = caller.call('slow').then(() => (slowDone = true));
    await caller.call('fast');
    expect(slowDone).toBe(false);
    release();
    await slow;
  });

  it('rejects when the operation fails or does not exist', async () => {
    const caller = link({
      boom: () => {
        throw new Error('no');
      }
    });
    await expect(caller.call('boom')).rejects.toThrow('no');
    await expect(caller.call('toString')).rejects.toThrow('Unknown operation');
  });

  it('rejects when the message cannot be sent', async () => {
    const caller = createCaller('x', () => Promise.reject(new Error('closed')));
    await expect(caller.call('hello')).rejects.toThrow('closed');
  });

  it('survives a caller that is gone', async () => {
    const reply = vi.fn(() => Promise.reject(new Error('closed')));
    const respond = createResponder({ hello: () => {} }, reply);
    await expect(respond({ id: 1, from: 'x', op: 'hello' })).resolves.toBeUndefined();
    expect(reply).toHaveBeenCalledWith('x', { id: 1 });
  });
});
