import { describe, expect, it, vi } from 'vitest';
import { DiceError } from '$lib/dice/errors';
import type { Roll } from '$lib/dice/history/store';
import { rollDice } from '$lib/dice/roll';
import type { TemplateVersion, Variable } from '../template/types';
import { version, zone } from '../testing/template';
import { createPlay } from './play.svelte';

const variables: Variable[] = [
  { id: 'v-str', name: 'force', label: '', type: 'number' },
  { id: 'v-mod', name: 'mod_force', label: '', type: 'number', formula: 'floor((force - 10) / 2)' },
  { id: 'v-ratio', name: 'ratio', label: '', type: 'number', formula: '10 / force' },
  { id: 'v-ins', name: 'inspire', label: '', type: 'boolean' },
  { id: 'v-name', name: 'nom', label: '', type: 'text' }
];

const attack = zone({ id: 'r', kind: 'roll', variable: null, roll: '1d20 + {mod_force}' });
const sheet = (over: Partial<TemplateVersion> = {}) =>
  version({ zones: [attack], variables, ...over });

const made = (input: string): Roll => ({
  id: 'roll-1',
  rolledAt: '2026-12-18T12:00:00.000Z',
  input,
  result: rollDice(input)
});

function setup(
  initial = {},
  roll: (notation: string) => Roll | DiceError = made,
  template = sheet()
) {
  const rolls = vi.fn(roll);
  const play = createPlay(template, initial, {
    save: async () => undefined,
    roll: rolls,
    delay: 10,
    maxDelay: 50
  });
  return { play, rolls };
}

describe('the dice of a roll zone', () => {
  it('are worked out from the sheet, as it is now', () => {
    const { play } = setup({ 'v-str': 16 });
    expect(play.notationOf(attack)).toBe('1d20 + 3');
    play.set(zone({ variable: 'v-str', kind: 'number' }), 8);
    expect(play.notationOf(attack)).toBe('1d20 - 1');
  });

  it('read a number not typed as 0, and a tick as 1', () => {
    const { play } = setup();
    expect(play.notationOf({ roll: '1d20 + {force}' })).toBe('1d20 + 0');
    play.set(zone({ variable: 'v-str', kind: 'number' }), 5);
    expect(play.notationOf({ roll: '1d20 + {force}' })).toBe('1d20 + 5');
    play.set(zone({ variable: 'v-str', kind: 'number' }), undefined);
    expect(play.notationOf({ roll: '1d20 + {inspire}' })).toBe('1d20 + 0');
    play.set(zone({ variable: 'v-ins', kind: 'checkbox' }), true);
    expect(play.notationOf({ roll: '1d20 + {inspire}' })).toBe('1d20 + 1');
  });

  it('are not there when a formula has no value, a name is unknown or there is no roll', () => {
    const { play } = setup();
    expect(play.notationOf({ roll: '1d20 + {ratio}' })).toBeUndefined();
    expect(play.notationOf({ roll: '1d20 + {mana}' })).toBeUndefined();
    expect(play.notationOf({ roll: '1d20 + {' })).toBeUndefined();
    expect(play.notationOf({})).toBeUndefined();
  });

  it('are not there in a version whose formulas do not compile', () => {
    const broken = sheet({
      variables: [{ id: 'v-x', name: 'x', label: '', type: 'number', formula: 'x' }]
    });
    const { play } = setup({}, made, broken);
    expect(play.notationOf({ roll: '1d20 + {x}' })).toBeUndefined();
  });
});

describe('rolling a roll zone', () => {
  it('rolls the dice and keeps the roll under the name of the zone', () => {
    const { play, rolls } = setup({ 'v-str': 16 });
    expect(play.rolled).toBeNull();
    play.rollZone(attack, 'Attaque');
    expect(rolls).toHaveBeenCalledWith('1d20 + 3');
    expect(play.rolled).toMatchObject({ name: 'Attaque', roll: { id: 'roll-1' } });
  });

  it('says that a formula has no value, without rolling', () => {
    const { play, rolls } = setup();
    play.rollZone({ roll: '1d20 + {ratio}' }, 'Ratio');
    expect(rolls).not.toHaveBeenCalled();
    expect(play.rolled).toEqual({ name: 'Ratio', failure: 'noValue' });
  });

  it('says what is wrong when the dice cannot be rolled', () => {
    const { play } = setup({}, () => new DiceError('tooManyDice', 4));
    play.rollZone(attack, 'Attaque');
    expect(play.rolled).toMatchObject({
      name: 'Attaque',
      failure: { code: 'tooManyDice', position: 4 }
    });
  });

  it('writes nothing into the sheet', () => {
    const { play } = setup({ 'v-str': 16 });
    play.rollZone(attack, 'Attaque');
    expect(play.values).toEqual({ 'v-str': 16 });
    expect(play.dirty()).toBe(false);
  });
});
