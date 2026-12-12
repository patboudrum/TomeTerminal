import { describe, expect, it } from 'vitest';
import type { RollDie } from '$lib/dice';
import { drawFromTable, parseTable, type Table } from '.';

/** A die that gives the listed values in order, and notes what it was asked. */
function scripted(values: number[], asked: number[] = []): RollDie {
  return (sides) => {
    asked.push(sides);
    const value = values.shift();
    if (value === undefined) throw new Error('Not enough scripted values');
    return value;
  };
}

const weighted = parseTable({
  format: 1,
  id: 'weather',
  name: 'Weather',
  mode: 'weighted',
  entries: [{ weight: 3, text: 'Clear' }, { text: 'Rain' }, { weight: 2, text: 'Storm' }]
});

const range = (dice: string, ...pairs: [number, number][]): Table =>
  parseTable({
    format: 1,
    id: 'ranged',
    name: 'Ranged',
    mode: 'range',
    dice,
    entries: pairs.map(([from, to]) => ({ from, to, text: `${from}-${to}` }))
  });

describe('drawFromTable', () => {
  it('gives each entry as many values as its weight', () => {
    const drawn = [1, 2, 3, 4, 5, 6].map((value) => {
      const asked: number[] = [];
      const result = drawFromTable(weighted, scripted([value], asked));
      expect(asked).toEqual([6]);
      expect(result.draw).toEqual({ kind: 'weighted', value, outOf: 6 });
      return result.text;
    });
    expect(drawn).toEqual(['Clear', 'Clear', 'Clear', 'Rain', 'Storm', 'Storm']);
  });

  it('keeps the table, the entry and its text in the result', () => {
    expect(drawFromTable(weighted, scripted([4]))).toMatchObject({
      tableId: 'weather',
      tableName: 'Weather',
      entry: 1,
      text: 'Rain'
    });
  });

  it('rolls the die of a range table and keeps each die', () => {
    const table = range('2d6', [2, 4], [5, 9], [10, 12]);
    const result = drawFromTable(table, scripted([4, 6]));
    expect(result).toMatchObject({ entry: 2, text: '10-12' });
    expect(result.draw).toMatchObject({
      kind: 'dice',
      roll: { notation: '2d6', total: 10, terms: [{ dice: [{ value: 4 }, { value: 6 }] }] }
    });
  });

  it('finds an entry for every value of d100', () => {
    const table = range('d100', [1, 50], [51, 99], [100, 100]);
    const texts = Array.from(
      { length: 100 },
      (_, index) => drawFromTable(table, scripted([index + 1])).text
    );
    expect(texts.filter((text) => text === '1-50')).toHaveLength(50);
    expect(texts.filter((text) => text === '51-99')).toHaveLength(49);
    expect(texts[99]).toBe('100-100');
  });

  it('finds an entry for every pair of d66', () => {
    const table = range('d66', [11, 26], [31, 46], [51, 66]);
    for (let tens = 1; tens <= 6; tens += 1) {
      for (let units = 1; units <= 6; units += 1) {
        const { entry } = drawFromTable(table, scripted([tens, units]));
        expect(entry).toBe(Math.ceil(tens / 2) - 1);
      }
    }
  });

  it('draws with a secure die by default, and the result survives JSON', () => {
    for (const table of [weighted, range('1d6', [1, 3], [4, 6])]) {
      const result = drawFromTable(table);
      expect(table.entries[result.entry]!.text).toBe(result.text);
      expect(JSON.parse(JSON.stringify(result))).toEqual(result);
    }
  });

  it('fails loudly on a table that was never checked', () => {
    const broken: Table = { ...range('1d6', [1, 6]), mode: 'range', dice: '1d8' } as Table;
    expect(() => drawFromTable(broken, scripted([8]))).toThrow('has no entry');
  });
});
