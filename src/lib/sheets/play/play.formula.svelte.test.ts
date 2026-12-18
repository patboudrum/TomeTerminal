import { DiceError } from '$lib/dice/errors';
import { describe, expect, it, vi } from 'vitest';
import { zone, version } from '../testing/template';
import type { TemplateVersion, Variable, Zone } from '../template/types';
import { createPlay } from './play.svelte';

const variables: Variable[] = [
  { id: 'v-str', name: 'force', label: 'Force', type: 'number' },
  { id: 'v-mod', name: 'mod_force', label: '', type: 'number', formula: 'floor((force - 10) / 2)' },
  { id: 'v-hp', name: 'pv', label: 'PV', type: 'number' },
  { id: 'v-hpmax', name: 'pv_max', label: '', type: 'number', formula: '8 + mod_force * 2' },
  { id: 'v-dice', name: 'des', label: '', type: 'number' },
  { id: 'v-name', name: 'nom', label: '', type: 'text' }
];

const modifier = zone({ id: 'zm', kind: 'number', variable: 'v-mod' });
const gauge: Zone = zone({ id: 'zg', kind: 'gauge', variable: 'v-hp', max: 'v-hpmax' });
const free: Zone = zone({ id: 'zf', kind: 'gauge', variable: 'v-hp' });
const counter: Zone = zone({ id: 'zc', kind: 'counter', variable: 'v-dice', step: 0.1 });
const plain: Zone = zone({ id: 'zp', kind: 'counter', variable: 'v-dice' });

const sheet = (over: Partial<TemplateVersion> = {}) =>
  version({ zones: [modifier, gauge, free, counter, plain], variables, ...over });

function setup(initial = {}, template = sheet()) {
  const save = vi.fn(async () => undefined);
  return {
    play: createPlay(template, initial, {
      save,
      roll: () => new DiceError('empty', 0),
      delay: 10,
      maxDelay: 50
    }),
    save
  };
}

describe('a formula on a sheet', () => {
  it('shows the result, and follows what is typed', () => {
    const { play } = setup({ 'v-str': 16 });
    expect(play.valueOf(modifier)).toBe(3);
    expect(play.isCalculated(modifier)).toBe(true);
    expect(play.isCalculated(gauge)).toBe(false);
    play.set(zone({ variable: 'v-str', kind: 'number' }), 8);
    expect(play.valueOf(modifier)).toBe(-1);
  });

  it('cannot be typed over', () => {
    const { play } = setup({ 'v-str': 16 });
    expect(play.set(modifier, 12)).toBe(false);
    expect(play.valueOf(modifier)).toBe(3);
    expect(play.dirty()).toBe(false);
  });

  it('shows nothing when there is no value, and a version without formulas still works', () => {
    const broken = sheet({
      variables: [{ id: 'v-x', name: 'x', label: '', type: 'number', formula: 'x' }]
    });
    const { play } = setup({}, broken);
    expect(play.valueOf(zone({ variable: 'v-x', kind: 'number' }))).toBeUndefined();
    expect(play.isCalculated(zone({ variable: 'v-x' }))).toBe(true);
    expect(play.isCalculated(zone({ variable: null }))).toBe(false);
    expect(play.maxOf({ max: 'v-x' })).toBeUndefined();
  });
});

describe('a gauge', () => {
  it('is held between 0 and its maximum, worked out by a formula', () => {
    const { play } = setup({ 'v-str': 16 });
    // 8 + 3 * 2 = 14
    expect(play.maxOf(gauge)).toBe(14);
    expect(play.set(gauge, 30)).toBe(true);
    expect(play.valueOf(gauge)).toBe(14);
    expect(play.set(gauge, -4)).toBe(true);
    expect(play.valueOf(gauge)).toBe(0);
    expect(play.set(gauge, 9)).toBe(true);
    expect(play.valueOf(gauge)).toBe(9);
  });

  it('has no ceiling without a maximum, or when the maximum is empty or zero', () => {
    const { play } = setup({});
    expect(play.maxOf(free)).toBeUndefined();
    // 8 + (-5) * 2 = -2: not a maximum.
    expect(play.maxOf(gauge)).toBeUndefined();
    play.set(free, 999);
    expect(play.valueOf(free)).toBe(999);
    play.set(gauge, 50);
    expect(play.valueOf(gauge)).toBe(50);
    expect(play.maxOf({ max: 'v-name' })).toBeUndefined();
    expect(play.maxOf({ max: 'v-gone' })).toBeUndefined();
  });

  it('says how full it is', () => {
    const { play } = setup({ 'v-str': 16, 'v-hp': 7 });
    expect(play.fill(gauge)).toBe(0.5);
    expect(play.fill(free)).toBeUndefined();
    const empty = setup({ 'v-str': 16 }).play;
    expect(empty.fill(gauge)).toBe(0);
    // A value kept above a maximum that has since gone down is a full gauge, not more.
    const over = setup({ 'v-str': 16, 'v-hp': 40 }).play;
    expect(over.fill(gauge)).toBe(1);
    // A value of the wrong type shows as empty.
    expect(setup({ 'v-str': 16, 'v-hp': 'a lot' }).play.fill(gauge)).toBe(0);
  });
});

describe('the buttons of a counter or a gauge', () => {
  it('add and take a step, 1 when the zone has none', () => {
    const { play } = setup();
    expect(play.adjust(plain, 1)).toBe(true);
    expect(play.adjust(plain, 1)).toBe(true);
    expect(play.valueOf(plain)).toBe(2);
    expect(play.adjust(plain, -1)).toBe(true);
    expect(play.valueOf(plain)).toBe(1);
    // A counter is at 0 when it is brought back there, and goes below it.
    expect(play.adjust(plain, -1)).toBe(true);
    expect(play.valueOf(plain)).toBe(0);
    play.adjust(plain, -1);
    expect(play.valueOf(plain)).toBe(-1);
  });

  it('keep the digits of a small step', () => {
    const { play } = setup();
    for (let i = 0; i < 3; i++) play.adjust(counter, 1);
    expect(play.valueOf(counter)).toBe(0.3);
  });

  it('stop a gauge at its two ends', () => {
    const { play } = setup({ 'v-str': 16, 'v-hp': 13 });
    play.adjust(gauge, 1);
    play.adjust(gauge, 1);
    expect(play.valueOf(gauge)).toBe(14);
    for (let i = 0; i < 20; i++) play.adjust(gauge, -1);
    expect(play.valueOf(gauge)).toBe(0);
  });

  it('start from 0 when the value is not a number, and do nothing without a variable', () => {
    const { play } = setup({ 'v-dice': 'many' });
    expect(play.adjust(plain, 1)).toBe(true);
    expect(play.valueOf(plain)).toBe(1);
    expect(play.adjust(zone({ variable: null, kind: 'counter' }), 1)).toBe(false);
    expect(play.adjust(modifier, 1)).toBe(false);
  });
});
