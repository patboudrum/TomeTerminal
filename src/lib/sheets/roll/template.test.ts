import { describe, expect, it } from 'vitest';
import {
  ROLL_LIMITS,
  checkRoll,
  parseRoll,
  readsVariable,
  referencesOfRoll,
  renameInRoll,
  resolveRoll,
  type RollPart
} from './template';

const variables = [
  { id: 'a', name: 'mod_force', type: 'number' as const },
  { id: 'b', name: 'nom', type: 'text' as const },
  { id: 'c', name: 'inspire', type: 'boolean' as const }
];

const parts = (source: string): readonly RollPart[] => {
  const parsed = parseRoll(source);
  if (!parsed.ok) throw new Error(`not a roll: ${source}`);
  return parsed.parts;
};

const resolve = (source: string, values: Record<string, number | undefined> = {}) =>
  resolveRoll(parts(source), (name) => values[name]);

describe('reading a roll', () => {
  it('keeps plain dice as they are', () => {
    expect(parts('2d6 + 3')).toEqual(['2d6 + 3']);
  });

  it('cuts text and formulas apart', () => {
    const read = parts('1d20 + {mod_force * 2} + 1');
    expect(read).toHaveLength(3);
    expect(read[0]).toBe('1d20 + ');
    expect(read[2]).toBe(' + 1');
    expect(typeof read[1]).toBe('object');
  });

  it('lists the variables a roll reads, each once', () => {
    expect(referencesOfRoll(parts('1d20 + {a} + {b + a} + {3}'))).toEqual(['a', 'b']);
    expect(referencesOfRoll(parts('1d20'))).toEqual([]);
  });

  it.each([
    ['', { code: 'empty' }],
    ['   ', { code: 'empty' }],
    ['x'.repeat(ROLL_LIMITS.length + 1), { code: 'tooLong', at: ROLL_LIMITS.length }],
    ['1d20 + {a', { code: 'unclosedBrace', at: 7 }],
    ['1d20 + {}', { code: 'emptyBraces', at: 8 }],
    ['1d20 + { }', { code: 'emptyBraces', at: 8 }],
    ['1d20 + {a +}', { code: 'unexpected', at: 11 }],
    ['1d20 + {Force}', { code: 'character', at: 8 }],
    ['{1}+{1}+{1}+{1}+{1}+{1}+{1}+{1}+{1}+{1}+{1}', { code: 'tooMany' }]
  ])('rejects %j', (source, problem) => {
    expect(parseRoll(source)).toEqual({ ok: false, problem });
  });
});

describe('working a roll out', () => {
  it('puts the numbers in', () => {
    expect(resolve('1d20 + {mod_force}', { mod_force: 3 })).toBe('1d20 + 3');
    expect(resolve('{n}d6', { n: 4 })).toBe('4d6');
    expect(resolve('1d20+{mod_force * 2}', { mod_force: 3 })).toBe('1d20 + 6');
  });

  it('rounds to a whole number', () => {
    expect(resolve('1d20 + {x}', { x: 2.5 })).toBe('1d20 + 3');
  });

  it('folds a negative number into the sign before it', () => {
    expect(resolve('1d20 + {x}', { x: -2 })).toBe('1d20 - 2');
    expect(resolve('1d20 - {x}', { x: -2 })).toBe('1d20 + 2');
    expect(resolve('1d20 - {x}', { x: 2 })).toBe('1d20 - 2');
    expect(resolve('1d20 +{x}', { x: 0 })).toBe('1d20 + 0');
  });

  it('writes a leading negative number as it is', () => {
    expect(resolve('{x} + 1d4', { x: -2 })).toBe('-2 + 1d4');
  });

  it('has no notation when a formula has no value', () => {
    expect(resolve('1d20 + {x}', {})).toBeUndefined();
    expect(resolve('1d20 + {1 / x}', { x: 0 })).toBeUndefined();
  });
});

describe('checking a roll', () => {
  it('accepts dice, with or without numbers', () => {
    expect(checkRoll('2d6 + 3', variables)).toBeUndefined();
    expect(checkRoll('1d20 + {mod_force} + {inspire}', variables)).toBeUndefined();
  });

  it('leaves a formula that has no value for 1 to the sheet', () => {
    expect(checkRoll('1d20 + {1 / (mod_force - 1)}', variables)).toBeUndefined();
  });

  it('says what cannot be read', () => {
    expect(checkRoll('1d20 + {', variables)).toEqual({ code: 'unclosedBrace', at: 7 });
  });

  it('refuses a name that is no variable, and a text', () => {
    expect(checkRoll('1d20 + {force}', variables)).toEqual({
      code: 'unknownVariable',
      name: 'force'
    });
    expect(checkRoll('1d20 + {nom}', variables)).toEqual({ code: 'notNumber', name: 'nom' });
  });

  it('refuses what is not dice once the numbers are in', () => {
    expect(checkRoll('banana', variables)).toEqual({ code: 'dice', dice: 'unexpected', at: 0 });
    expect(checkRoll('1d20 +', variables)).toMatchObject({ code: 'dice' });
  });
});

describe('the variables a roll reads', () => {
  it('knows whether it reads one', () => {
    expect(readsVariable('1d20 + {mod_force}', 'mod_force')).toBe(true);
    expect(readsVariable('1d20 + {mod_force}', 'force')).toBe(false);
    expect(readsVariable('1d20 + {', 'force')).toBe(false);
  });

  it('follows a variable to its new name, and changes nothing else', () => {
    expect(renameInRoll('1d20 + { mod_force * 2 } + mod_force', 'mod_force', 'bonus')).toBe(
      '1d20 + { bonus * 2 } + mod_force'
    );
    expect(renameInRoll('1d20 + {', 'a', 'b')).toBe('1d20 + {');
    expect(renameInRoll('2d6', 'a', 'b')).toBe('2d6');
  });
});
