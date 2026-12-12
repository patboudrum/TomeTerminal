import { describe, expect, it } from 'vitest';
import { DiceError, formatDice, parseDice, type DiceErrorCode } from '.';

const canonical = (input: string) => formatDice(parseDice(input));

describe('parseDice', () => {
  it.each([
    // Sums, groups and signs
    ['d6', '1d6'],
    ['1d20+5', '1d20+5'],
    ['1d20-5', '1d20-5'],
    ['2d6+1d4+3', '2d6+1d4+3'],
    [' 2 D 6 + 3 ', '2d6+3'],
    ['-1d4+10', '-1d4+10'],
    ['+1d4', '1d4'],
    ['10-1d6', '10-1d6'],
    // Special dice
    ['d100', '1d100'],
    ['d%', '1d100'],
    ['4dF', '4dF'],
    ['4df+2', '4dF+2'],
    ['d66', 'd66'],
    ['1d66', 'd66'],
    // Keep and drop
    ['4d6kh3', '4d6kh3'],
    ['4d6k3', '4d6kh3'],
    ['2d20kl1', '2d20kl1'],
    ['2d20KH', '2d20kh1'],
    ['4d6dl1', '4d6dl1'],
    ['5d6dh2', '5d6dh2'],
    ['4dFkh2', '4dFkh2'],
    // Advantage
    ['d20adv', '2d20kh1'],
    ['1d20dis+4', '2d20kl1+4'],
    // Explosions
    ['3d6!', '3d6!'],
    ['3d6!6', '3d6!'],
    ['3d6!5', '3d6!5'],
    ['3d6!>=5', '3d6!>=5'],
    ['4d6!kh3', '4d6!kh3'],
    // Rerolls
    ['2d6r', '2d6r1'],
    ['2d6r<3', '2d6r<3'],
    ['2d6ro<=2', '2d6ro<=2'],
    ['d6ro>=1', '1d6ro>=1'],
    // Pools
    ['6d10>=8', '6d10>=8'],
    ['6d6=6', '6d6=6'],
    ['5d6>4', '5d6>4'],
    ['5d6<3', '5d6<3'],
    ['5d6<=2+1', '5d6<=2+1'],
    ['10d10>=8!', '10d10>=8!'],
    ['10d10!>=9>=8', '10d10>=8!>=9'],
    ['4d6>=5+2d6>=5', '4d6>=5+2d6>=5']
  ])('reads %j as %s', (input, expected) => {
    expect(canonical(input)).toBe(expected);
    // The canonical form is stable and means the same thing.
    expect(parseDice(expected)).toEqual(parseDice(input));
  });

  it('keeps the meaning of every modifier', () => {
    expect(parseDice('8d10r1>=8!kh5-2').terms).toEqual([
      {
        kind: 'dice',
        sign: 1,
        count: 8,
        sides: 10,
        reroll: { condition: { compare: '=', value: 1 }, once: false },
        success: { compare: '>=', value: 8 },
        explode: { compare: '=', value: 10 },
        selection: { mode: 'keep', end: 'highest', count: 5 }
      },
      { kind: 'constant', sign: -1, value: 2 }
    ]);
  });

  it.each<[string, DiceErrorCode, number]>([
    ['', 'empty', 0],
    ['   ', 'empty', 0],
    ['d6+'.repeat(100), 'tooLong', 200],
    ['abc', 'unexpected', 0],
    ['1d6+', 'incomplete', 4],
    ['1d6 - ', 'incomplete', 6],
    ['+', 'incomplete', 1],
    ['1d6 2', 'unexpected', 4],
    ['1d6d8', 'unexpected', 3],
    ['1d6+-2', 'unexpected', 4],
    ['1d', 'missingNumber', 2],
    ['1d6>=', 'missingNumber', 5],
    ['1d6!>', 'missingNumber', 5],
    ['5', 'noDice', 0],
    ['1+2', 'noDice', 0],
    [`1d6${'+1'.repeat(20)}`, 'tooManyTerms', 42],
    ['0d6', 'tooManyDice', 0],
    ['1001d6', 'tooManyDice', 0],
    ['1000d6+1d6', 'tooManyDice', 7],
    ['999d6+d66', 'tooManyDice', 6],
    ['2d66', 'tooManyDice', 0],
    ['0d66', 'tooManyDice', 0],
    ['1d1', 'invalidSides', 0],
    ['1d0', 'invalidSides', 0],
    ['1d1001', 'invalidSides', 0],
    ['1d6+1000001', 'numberTooLarge', 4],
    ['1d6+99999999999999999999', 'numberTooLarge', 4],
    ['4d6kh3dl1', 'duplicateModifier', 6],
    ['2d20advkh1', 'duplicateModifier', 7],
    ['3d6!!', 'duplicateModifier', 4],
    ['3d6rro', 'duplicateModifier', 4],
    ['3d6>4<2', 'duplicateModifier', 5],
    ['d66kh1', 'unsupportedModifier', 0],
    ['d66!', 'unsupportedModifier', 0],
    ['4dF!', 'unsupportedModifier', 3],
    ['4dFr', 'unsupportedModifier', 3],
    ['4dF>=1', 'unsupportedModifier', 3],
    ['4d6kh5', 'invalidSelection', 0],
    ['4d6kh0', 'invalidSelection', 0],
    ['4d6dl4', 'invalidSelection', 0],
    ['2d20adv', 'advantageCount', 0],
    ['d6>=7', 'conditionNeverMatches', 0],
    ['d6!7', 'conditionNeverMatches', 0],
    ['d6r<1', 'conditionNeverMatches', 0],
    ['d6!>=1', 'conditionAlwaysMatches', 0],
    ['d6r<=6', 'conditionAlwaysMatches', 0],
    ['d2r1!2', 'conditionAlwaysMatches', 0],
    ['6d10>=8+1d6', 'mixedPool', 8],
    ['d66+d6>=5', 'mixedPool', 4]
  ])('rejects %j (%s at %i)', (input, code, position) => {
    let caught: unknown;
    try {
      parseDice(input);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(DiceError);
    expect(caught).toMatchObject({ code, position });
  });

  it('accepts expressions at the limits', () => {
    expect(() => parseDice('1000d1000+1000000')).not.toThrow();
    expect(() => parseDice(`1d6${'+1'.repeat(19)}`)).not.toThrow();
  });
});
