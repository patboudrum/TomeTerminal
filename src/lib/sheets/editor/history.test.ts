import { describe, expect, it } from 'vitest';
import { createSnapshots } from './history';

describe('snapshots', () => {
  it('goes back and forth between states', () => {
    const history = createSnapshots('a');
    expect(history.canUndo || history.canRedo).toBe(false);
    history.commit('b');
    history.commit('c');
    expect(history.current).toBe('c');
    expect(history.undo()).toBe('b');
    expect(history.canRedo).toBe(true);
    expect(history.undo()).toBe('a');
    expect(history.undo()).toBeUndefined();
    expect(history.redo()).toBe('b');
    expect(history.redo()).toBe('c');
    expect(history.redo()).toBeUndefined();
    expect(history.canRedo).toBe(false);
  });

  it('forgets what was undone once something new is done', () => {
    const history = createSnapshots('a');
    history.commit('b');
    history.undo();
    history.commit('c');
    expect(history.canRedo).toBe(false);
    expect(history.undo()).toBe('a');
  });

  it('makes no step of the state it already is in', () => {
    const history = createSnapshots('a');
    history.commit('a');
    expect(history.canUndo).toBe(false);
  });

  it('makes one step of a run of changes with the same key', () => {
    const history = createSnapshots('a');
    history.commit('b', 'nudge');
    history.commit('c', 'nudge');
    history.commit('d', 'nudge');
    expect(history.undo()).toBe('a');
    history.redo();
    history.commit('e', 'other');
    expect(history.undo()).toBe('d');
  });

  it('does not join a change to what was undone', () => {
    const history = createSnapshots('a');
    history.commit('b', 'nudge');
    history.commit('c', 'nudge');
    history.undo();
    history.commit('d', 'nudge');
    expect(history.undo()).toBe('a');
  });

  it('does not join a keyed change to one without a key', () => {
    const history = createSnapshots('a');
    history.commit('b');
    history.commit('c', 'nudge');
    expect(history.undo()).toBe('b');
  });

  it('keeps only the latest steps', () => {
    const history = createSnapshots(0, 3);
    for (let n = 1; n <= 6; n++) history.commit(n);
    const seen = [];
    for (let undone = history.undo(); undone !== undefined; undone = history.undo()) {
      seen.push(undone);
    }
    expect(seen).toEqual([5, 4, 3]);
  });

  it('knows whether what is current was saved', () => {
    const history = createSnapshots('a');
    expect(history.dirty).toBe(false);
    history.commit('b');
    expect(history.dirty).toBe(true);
    history.markSaved();
    expect(history.dirty).toBe(false);
    history.commit('c');
    history.markSaved('b');
    expect(history.dirty).toBe(true);
    history.undo();
    expect(history.dirty).toBe(false);
  });
});
