import { describe, expect, it } from 'vitest';
import { DiceError } from '$lib/dice';
import { TableError, tableDie } from '.';

const failure = (notation: string): TableError => {
  try {
    tableDie(notation);
  } catch (error) {
    if (error instanceof TableError) return error;
    throw error;
  }
  throw new Error(`${notation} was accepted`);
};

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index);

describe('tableDie', () => {
  it.each([
    ['d6', '1d6', range(1, 6)],
    ['D%', '1d100', range(1, 100)],
    [' 2d6 ', '2d6', range(2, 12)],
    ['1d20+5', '1d20+5', range(6, 25)],
    ['1d6-1d4', '1d6-1d4', range(-3, 5)],
    ['4dF', '4dF', range(-4, 4)],
    ['d20adv', '2d20kh1', range(1, 20)],
    ['4d6dl1', '4d6dl1', range(3, 18)],
    ['1d1000', '1d1000', range(1, 1000)]
  ])('lists the results of %s', (input, notation, values) => {
    expect(tableDie(input)).toEqual({ notation, values });
  });

  it('gives the 36 results of d66, without the digits 0, 7, 8 and 9', () => {
    const { values } = tableDie('d66');
    expect(values).toHaveLength(36);
    expect(values.slice(4, 8)).toEqual([15, 16, 21, 22]);
  });

  it.each(['d66+1', 'd66+d6', '-d66', '1d6!', '1d6r', '3d6>=5'])('refuses %s', (notation) => {
    expect(failure(notation).code).toBe('unsupportedDice');
  });

  it('refuses a die with too many results', () => {
    expect(failure('1d1000+1d2').code).toBe('tooManyValues');
    expect(failure('1000d1000').code).toBe('tooManyValues');
  });

  it('passes on what is wrong with the notation', () => {
    const error = failure('1d');
    expect(error).toMatchObject({ code: 'invalidDice', field: 'dice' });
    expect(error.cause).toBeInstanceOf(DiceError);
  });
});
