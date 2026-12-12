import { describe, expect, it } from 'vitest';
import type { RollDie } from '$lib/dice';
import { DRAW_LIMITS, drawFromTable, parseTable, type DrawResult, type Table } from '.';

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

/** A table whose entries are written as `[text, ...linked ids]`; `id*3` asks for three draws. */
const linking = (id: string, ...entries: [string, ...string[]][]): Table =>
  parseTable({
    format: 1,
    id,
    name: id.toUpperCase(),
    mode: 'weighted',
    entries: entries.map(([text, ...links]) => ({
      text,
      links: links.map((link) => {
        const [table, times] = link.split('*');
        return { table, times: Number(times ?? 1) };
      })
    }))
  });

/** The result and what it set off, as nested text. */
const told = (result: DrawResult): string => {
  const rest = result.followed.map((item) =>
    item.kind === 'drawn'
      ? told(item.result)
      : item.kind === 'missing'
        ? '?'
        : `${item.kind}:${item.tableName}`
  );
  return result.text + (rest.length ? `(${rest.join(' ')})` : '');
};

describe('drawFromTable with links', () => {
  const first: RollDie = () => 1;
  const finder =
    (...tables: Table[]) =>
    (id: string) =>
      tables.find((table) => table.id === id);

  it('draws from each linked table, as many times as asked', () => {
    const ambush = linking('ambush', ['Ambush', 'foe*2', 'place']);
    const find = finder(linking('foe', ['Orc']), linking('place', ['Cave']));
    expect(told(drawFromTable(ambush, first, find))).toBe('Ambush(Orc Orc Cave)');
  });

  it('follows links in depth', () => {
    const find = finder(linking('b', ['B', 'c']), linking('c', ['C']));
    expect(told(drawFromTable(linking('a', ['A', 'b']), first, find))).toBe('A(B(C))');
  });

  it('says when a linked table does not exist', () => {
    expect(told(drawFromTable(linking('a', ['A', 'gone']), first))).toBe('A(?)');
  });

  it('rerolls on itself among the entries that do not reroll', () => {
    const table = linking('t', ['Twice', 't*2'], ['Gold'], ['Gems']);
    const asked: number[] = [];
    const result = drawFromTable(table, scripted([1, 1, 2], asked));
    expect(told(result)).toBe('Twice(Gold Gems)');
    expect(asked).toEqual([3, 2, 2]);
    const [again] = result.followed;
    expect(again).toMatchObject({ result: { entry: 1, draw: { outOf: 2, value: 1 } } });
  });

  it('rolls the die of a range table again until it gives no reroll', () => {
    const table = parseTable({
      format: 1,
      id: 't',
      name: 'T',
      mode: 'range',
      dice: '1d6',
      entries: [
        { from: 1, to: 5, links: [{ table: 't', times: 2 }] },
        { from: 6, text: 'Gold' }
      ]
    });
    expect(told(drawFromTable(table, scripted([2, 3, 6, 6])))).toBe('(Gold Gold)');
  });

  it('does not go round a loop', () => {
    const a = linking('a', ['A', 'b']);
    const find = finder(a, linking('b', ['B', 'a']));
    expect(told(drawFromTable(a, first, find))).toBe('A(B(loop:A))');
  });

  it('stops going down after too many tables', () => {
    const chain = Array.from({ length: 12 }, (_, i) => linking(`t${i}`, [`${i}`, `t${i + 1}`]));
    const text = told(drawFromTable(chain[0]!, first, finder(...chain)));
    expect(text).toContain(`9(limit:T${DRAW_LIMITS.depth})`);
  });

  it('bounds the draws of one draw', () => {
    const wide = linking('a', ['A', 'b*20', 'b*20', 'b*20']);
    const find = finder(linking('b', ['B', 'c*2']), linking('c', ['C']));
    const count = (result: DrawResult): number =>
      result.followed.reduce(
        (total, item) => total + (item.kind === 'drawn' ? 1 + count(item.result) : 0),
        0
      );
    const result = drawFromTable(wide, first, find);
    expect(count(result)).toBe(DRAW_LIMITS.followed);
    expect(told(result)).toContain('limit:B');
  });
});
