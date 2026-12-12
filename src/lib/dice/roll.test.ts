import { describe, expect, it } from 'vitest';
import { LIMITS, rollDice, type RollDie, type RollResult } from '.';

/** A die that gives the listed values in order. */
function scripted(...values: number[]): RollDie {
  return () => {
    const value = values.shift();
    if (value === undefined) throw new Error('Not enough scripted values');
    return value;
  };
}

/** Values of the first term, with `-` dropped, `~` rerolled, `+` from an explosion, `*` success. */
const shown = (result: RollResult) =>
  result.terms[0]!.dice.map(
    ({ value, status, fromExplosion, success }) =>
      (status === 'dropped' ? '-' : status === 'rerolled' ? '~' : '') +
      (fromExplosion ? '+' : '') +
      value +
      (success ? '*' : '')
  ).join(' ');

function roll(notation: string, ...values: number[]) {
  const result = rollDice(notation, scripted(...values));
  return { result, dice: shown(result), total: result.total };
}

describe('rollDice', () => {
  it('asks each die for its number of sides', () => {
    const asked: number[] = [];
    rollDice('2d6+d20+d100+d66+1dF', (sides) => {
      asked.push(sides);
      return 1;
    });
    expect(asked).toEqual([6, 6, 20, 100, 6, 6, 3]);
  });

  it('adds groups and constants, with their signs', () => {
    const { result, total } = roll('2d6-1d4+3', 5, 6, 2);
    expect(total).toBe(12);
    expect(result.terms.map((term) => term.subtotal)).toEqual([11, -2, 3]);
    expect(result).toMatchObject({ notation: '2d6-1d4+3', mode: 'sum', truncated: false });
  });

  it('reads Fudge dice as -1, 0 and +1', () => {
    expect(roll('4dF', 1, 2, 3, 3)).toMatchObject({ dice: '-1 0 1 1', total: 1 });
  });

  it('reads d66 as tens and units', () => {
    expect(roll('d66', 4, 2)).toMatchObject({ dice: '4 2', total: 42 });
    expect(roll('100-d66', 1, 1)).toMatchObject({ total: 89 });
  });

  it.each([
    ['4d6kh3', '4 -1 6 5', 15],
    ['4d6kl3', '4 1 -6 5', 10],
    ['4d6dl1', '4 -1 6 5', 15],
    ['4d6dh1', '4 1 -6 5', 10]
  ])('selects the dice of %s', (notation, dice, total) => {
    expect(roll(notation, 4, 1, 6, 5)).toMatchObject({ dice, total });
  });

  it('keeps the first of equal values', () => {
    expect(roll('3d6kh1', 5, 5, 2).dice).toBe('5 -5 -2');
  });

  it('rolls advantage and disadvantage', () => {
    expect(roll('d20adv', 7, 15)).toMatchObject({ dice: '-7 15', total: 15 });
    expect(roll('d20dis', 7, 15)).toMatchObject({ dice: '7 -15', total: 7 });
  });

  it('adds a die for each explosion', () => {
    expect(roll('2d6!', 6, 6, 2, 3)).toMatchObject({ dice: '6 +6 +2 3', total: 17 });
    expect(roll('1d6!>=5', 5, 1)).toMatchObject({ dice: '5 +1', total: 6 });
  });

  it('selects among exploded dice', () => {
    expect(roll('2d6!kh2', 6, 2, 3)).toMatchObject({ dice: '6 -+2 3', total: 9 });
  });

  it('rerolls until the value no longer matches', () => {
    expect(roll('2d6r<3', 1, 2, 5, 4)).toMatchObject({ dice: '~1 ~2 5 4', total: 9 });
  });

  it('rerolls once only with ro', () => {
    expect(roll('2d6ro<3', 1, 2, 5)).toMatchObject({ dice: '~1 2 5', total: 7 });
  });

  it('rerolls the dice added by explosions too', () => {
    expect(roll('1d6r1!', 6, 1, 4)).toMatchObject({ dice: '6 ~+1 +4', total: 10 });
  });

  it('counts successes in a pool', () => {
    const { result, dice, total } = roll('5d10>=8', 8, 3, 10, 7, 9);
    expect({ dice, total, mode: result.mode }).toEqual({
      dice: '8* 3 10* 7 9*',
      total: 3,
      mode: 'successes'
    });
  });

  it('counts automatic and negative successes', () => {
    expect(roll('2d6>=5+2', 5, 1).total).toBe(3);
    expect(roll('2d6>=5-2d6>=5', 5, 6, 6, 1).total).toBe(1);
  });

  it('counts successes among exploded and selected dice only', () => {
    expect(roll('3d6>=5!kh2', 6, 5, 1, 5)).toMatchObject({ dice: '6* +5* -1 -5', total: 2 });
  });

  it('gives a result that survives JSON', () => {
    const { result } = roll('2d20kh1+d66+3', 4, 9, 1, 2);
    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
  });

  it('stops explosions when the draws run out', () => {
    const result = rollDice('1d6!', () => 6);
    expect(result.truncated).toBe(true);
    expect(result.terms[0]!.dice).toHaveLength(LIMITS.draws);
  });

  it('stops rerolls when the draws run out, and still rolls the other dice', () => {
    const result = rollDice('1d6r1+2d6', () => 1);
    expect(result.truncated).toBe(true);
    expect(result.terms[0]!.dice).toHaveLength(LIMITS.draws);
    expect(result.terms[1]!.dice).toHaveLength(2);
    expect(result.total).toBe(3);
  });

  it.each<[string, number, number]>([
    ['1d20+5', 6, 25],
    ['4d6kh3', 3, 18],
    ['4dF', -4, 4],
    ['d66', 11, 66],
    ['10d10>=8', 0, 10],
    ['d100r<=50', 51, 100]
  ])('stays in range with real dice: %s', (notation, low, high) => {
    for (let index = 0; index < 500; index += 1) {
      const { total } = rollDice(notation);
      expect(total).toBeGreaterThanOrEqual(low);
      expect(total).toBeLessThanOrEqual(high);
    }
  });
});
