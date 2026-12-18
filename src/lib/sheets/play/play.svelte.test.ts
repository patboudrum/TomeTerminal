import { DiceError } from '$lib/dice/errors';
import { describe, expect, it, vi } from 'vitest';
import { version, zone } from '../testing/template';
import { createPlay } from './play.svelte';

const DELAY = { delay: 10, maxDelay: 50 };

function setup(initial = {}, save: (values: unknown) => Promise<void> = async () => undefined) {
  const saved = vi.fn(save);
  const play = createPlay(version(), initial, {
    save: saved,
    roll: () => new DiceError('empty', 0),
    ...DELAY
  });
  return { play, saved };
}

const name = zone();
const inspired = zone({ id: 'z2', page: 1, kind: 'checkbox', variable: 'v-inspired' });
const hp = zone({ id: 'z3', kind: 'number', variable: 'v-hp' });
const free = zone({ id: 'z4', variable: null });
const unknown = zone({ id: 'z5', variable: 'v-gone' });

describe('a sheet being played', () => {
  it('starts with the values of the sheet, and tells which zones are on a page', () => {
    const { play } = setup({ 'v-name': 'Élodie' });
    expect(play.values).toEqual({ 'v-name': 'Élodie' });
    expect(play.valueOf(name)).toBe('Élodie');
    expect(play.status).toBe('saved');
    expect(play.zonesOf(0).map(({ id }) => id)).toEqual(['z1']);
    expect(play.zonesOf(1).map(({ id }) => id)).toEqual(['z2']);
    expect(play.zonesOf(7)).toEqual([]);
  });

  it('finds the variable of a zone, or none', () => {
    const { play } = setup();
    expect(play.variableOf(name)?.id).toBe('v-name');
    expect(play.variableOf(free)).toBeUndefined();
    expect(play.variableOf(unknown)).toBeUndefined();
  });

  it('shows nothing for a value of the wrong type, or for a zone with no variable', () => {
    const { play } = setup({ 'v-name': 12, 'v-hp': 'many' });
    expect(play.valueOf(name)).toBeUndefined();
    expect(play.valueOf(hp)).toBeUndefined();
    expect(play.valueOf(free)).toBeUndefined();
  });

  it('keeps what is typed in any kind of zone, and saves it once after a pause', async () => {
    vi.useFakeTimers();
    try {
      const { play, saved } = setup();
      expect(play.set(name, 'Él')).toBe(true);
      expect(play.set(name, 'Élodie')).toBe(true);
      expect(play.set(hp, 12)).toBe(true);
      expect(play.set(inspired, true)).toBe(true);
      expect(play.status).toBe('pending');
      expect(play.dirty()).toBe(true);
      expect(saved).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(20);
      expect(saved).toHaveBeenCalledExactlyOnceWith({
        'v-name': 'Élodie',
        'v-hp': 12,
        'v-inspired': true
      });
      expect(play.status).toBe('saved');
      expect(play.dirty()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('shares a value between the zones of one variable', () => {
    const { play } = setup();
    const again = zone({ id: 'z9', page: 1, variable: 'v-name' });
    play.set(name, 'Élodie');
    expect(play.valueOf(again)).toBe('Élodie');
  });

  it('clears a value with an empty text, an unticked box or nothing', () => {
    const { play } = setup({ 'v-name': 'Élodie', 'v-inspired': true, 'v-hp': 3 });
    expect(play.set(name, '')).toBe(true);
    expect(play.set(inspired, false)).toBe(true);
    expect(play.set(hp, undefined)).toBe(true);
    expect(play.values).toEqual({});
  });

  it('refuses what cannot be a value, and keeps the last one', () => {
    const { play } = setup({ 'v-hp': 3 });
    expect(play.set(hp, NaN)).toBe(false);
    expect(play.set(hp, '3')).toBe(false);
    expect(play.set(hp, null)).toBe(false);
    expect(play.set(name, 12)).toBe(false);
    expect(play.values).toEqual({ 'v-hp': 3 });
    expect(play.dirty()).toBe(false);
  });

  it('has nowhere to put a value for a zone with no variable', () => {
    const { play } = setup();
    expect(play.set(free, 'x')).toBe(false);
    expect(play.set(unknown, 'x')).toBe(false);
    expect(play.dirty()).toBe(false);
  });

  it('changes nothing, and saves nothing, when the value is the same', () => {
    const { play } = setup({ 'v-name': 'Élodie' });
    const before = play.values;
    expect(play.set(name, 'Élodie')).toBe(true);
    expect(play.values).toBe(before);
    expect(play.dirty()).toBe(false);
  });

  it('saves at once when asked, and says when it could not', async () => {
    let fail = true;
    const { play, saved } = setup({}, async () => {
      if (fail) throw new Error('disk full');
    });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    play.set(name, 'Élodie');
    expect(await play.flush()).toBe(false);
    expect(play.status).toBe('failed');
    expect(play.dirty()).toBe(true);
    // What was typed is still there, and goes when it can.
    expect(play.valueOf(name)).toBe('Élodie');
    fail = false;
    expect(await play.flush()).toBe(true);
    expect(play.status).toBe('saved');
    expect(saved).toHaveBeenCalledTimes(2);
  });

  it('has nothing to save when nothing was typed', async () => {
    const { play, saved } = setup();
    expect(await play.flush()).toBe(true);
    expect(saved).not.toHaveBeenCalled();
  });
});
