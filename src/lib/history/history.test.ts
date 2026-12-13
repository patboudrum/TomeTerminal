import { describe, expect, it, vi } from 'vitest';
import { ActionFailed, createHistory, type Action } from './history';

function counter() {
  const state = { value: 0 };
  const add = (n: number, subject?: string): Action<string> => {
    state.value += n;
    return {
      description: `add ${n}`,
      ...(subject ? { subject } : {}),
      undo: async () => void (state.value -= n),
      redo: async () => void (state.value += n)
    };
  };
  return { state, add };
}

describe('history', () => {
  it('undoes and redoes in order', async () => {
    const { state, add } = counter();
    const history = createHistory<string>();
    history.record(add(1));
    history.record(add(10));
    expect((await history.undo())?.description).toBe('add 10');
    await history.undo();
    expect(state.value).toBe(0);
    await history.redo();
    expect(state.value).toBe(1);
    expect(history.nextUndo()?.description).toBe('add 1');
    expect(history.nextRedo()?.description).toBe('add 10');
  });

  it('does nothing when there is nothing to revert', async () => {
    const history = createHistory();
    expect(await history.undo()).toBeUndefined();
    expect(await history.redo()).toBeUndefined();
  });

  it('drops the redo stack on a new action', () => {
    const { add } = counter();
    const history = createHistory<string>();
    history.record(add(1));
    void history.undo().then(() => {
      history.record(add(2));
      expect(history.nextRedo()).toBeUndefined();
    });
  });

  it('runs overlapping requests one at a time', async () => {
    const order: string[] = [];
    const history = createHistory<string>();
    for (const name of ['a', 'b']) {
      history.record({
        description: name,
        undo: async () => {
          order.push(`start ${name}`);
          await new Promise((done) => setTimeout(done, 5));
          order.push(`end ${name}`);
        },
        redo: async () => {}
      });
    }
    await Promise.all([history.undo(), history.undo()]);
    expect(order).toEqual(['start b', 'end b', 'start a', 'end a']);
  });

  it('drops an action that fails and keeps working', async () => {
    const { state, add } = counter();
    const history = createHistory<string>();
    history.record(add(1));
    history.record({
      description: 'broken',
      undo: async () => {
        throw new Error('gone');
      },
      redo: async () => {}
    });
    await expect(history.undo()).rejects.toThrow(ActionFailed);
    await history.undo();
    expect(state.value).toBe(0);
  });

  it('forgets what is about a subject', () => {
    const { add } = counter();
    const history = createHistory<string>();
    history.record(add(1, 'x'));
    history.record(add(2));
    history.record(add(3, 'x'));
    history.forget('x');
    expect(history.nextUndo()?.description).toBe('add 2');
  });

  it('forgets what belongs to a subject that is gone', () => {
    const { add } = counter();
    const history = createHistory<string>();
    history.record(add(1, 'other'));
    history.record({ ...add(2, 'scenario'), scope: 'campaign' });
    history.forget('campaign');
    expect(history.nextUndo()?.description).toBe('add 1');
  });

  it('keeps a bounded number of actions and reports changes', async () => {
    const { state, add } = counter();
    const changed = vi.fn();
    const history = createHistory<string>(2, changed);
    [1, 10, 100].forEach((n) => history.record(add(n)));
    await history.undo();
    await history.undo();
    await history.undo();
    expect(state.value).toBe(1);
    expect(changed).toHaveBeenCalledTimes(5);
  });
});
