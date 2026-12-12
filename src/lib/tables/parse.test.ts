import { describe, expect, it } from 'vitest';
import { parseTable, TABLE_LIMITS, TableError } from '.';

const weighted = {
  format: 1,
  id: 'weather',
  name: 'Weather',
  mode: 'weighted',
  entries: [{ weight: 3, text: 'Clear' }, { text: 'Rain' }]
};

const ranged = {
  format: 1,
  id: 'weather-d6',
  name: 'Weather',
  mode: 'range',
  dice: 'd6',
  entries: [
    { from: 1, to: 4, text: 'Clear' },
    { from: 5, text: 'Rain' },
    { from: 6, text: 'Storm' }
  ]
};

const failure = (data: unknown): TableError => {
  try {
    parseTable(data);
  } catch (error) {
    if (error instanceof TableError) return error;
    throw error;
  }
  throw new Error('The table was accepted');
};

const ranges = (...pairs: [number, number][]) =>
  pairs.map(([from, to]) => ({ from, to, text: 'x' }));

describe('parseTable', () => {
  it('reads a weighted table, with a weight of 1 by default', () => {
    expect(parseTable(weighted)).toEqual({
      ...weighted,
      entries: [
        { weight: 3, text: 'Clear' },
        { weight: 1, text: 'Rain' }
      ]
    });
  });

  it('reads a range table, completing single results and the notation', () => {
    expect(parseTable(ranged)).toEqual({
      ...ranged,
      dice: '1d6',
      entries: [
        { from: 1, to: 4, text: 'Clear' },
        { from: 5, to: 5, text: 'Rain' },
        { from: 6, to: 6, text: 'Storm' }
      ]
    });
  });

  it('trims texts and drops unknown fields', () => {
    const table = parseTable({
      ...weighted,
      name: '  Weather ',
      extra: true,
      entries: [{ text: ' Clear\n', colour: 'blue' }]
    });
    expect(table).toEqual({
      format: 1,
      id: 'weather',
      name: 'Weather',
      mode: 'weighted',
      entries: [{ weight: 1, text: 'Clear' }]
    });
  });

  it('accepts ranges in any order and d66 ranges across tens', () => {
    const entries = ranges([41, 66], [11, 23], [24, 36]);
    expect(parseTable({ ...ranged, dice: 'd66', entries })).toMatchObject({ entries });
  });

  it.each([null, 'table', [], 12])('refuses %j', (data) => {
    expect(failure(data)).toMatchObject({ code: 'invalidField', field: 'table' });
  });

  it.each([0, 2, '1', undefined])('refuses the format %j', (format) => {
    expect(failure({ ...weighted, format }).code).toBe('unsupportedFormat');
  });

  it.each([
    ['id', undefined],
    ['id', ''],
    ['id', 'with space'],
    ['id', '../up'],
    ['id', 'a'.repeat(101)],
    ['name', '   '],
    ['name', 'a'.repeat(TABLE_LIMITS.name + 1)],
    ['mode', 'other'],
    ['entries', {}]
  ])('refuses %s = %j', (field, value) => {
    expect(failure({ ...weighted, [field]: value })).toMatchObject({
      code: 'invalidField',
      field
    });
  });

  it('bounds the number of entries', () => {
    expect(failure({ ...weighted, entries: [] }).code).toBe('noEntries');
    const entries = Array.from({ length: TABLE_LIMITS.entries + 1 }, () => ({ text: 'x' }));
    expect(failure({ ...weighted, entries }).code).toBe('tooManyEntries');
  });

  it.each([
    ['entries', null],
    ['text', {}],
    ['text', { text: 3 }],
    ['text', { text: 'a'.repeat(TABLE_LIMITS.text + 1) }],
    ['weight', { text: 'x', weight: 0 }],
    ['weight', { text: 'x', weight: 1.5 }],
    ['weight', { text: 'x', weight: '2' }],
    ['weight', { text: 'x', weight: TABLE_LIMITS.weight + 1 }]
  ])('names the bad %s of a weighted entry: %j', (field, entry) => {
    expect(failure({ ...weighted, entries: [{ text: 'ok' }, entry] })).toMatchObject({
      code: 'invalidField',
      field,
      entry: 1
    });
  });

  it.each([
    ['from', { text: 'x' }],
    ['from', { text: 'x', from: 1.5 }],
    ['to', { text: 'x', from: 1, to: '6' }],
    ['text', { from: 1, to: 6 }]
  ])('names the bad %s of a range entry: %j', (field, entry) => {
    expect(failure({ ...ranged, entries: [entry] })).toMatchObject({
      code: 'invalidField',
      field,
      entry: 0
    });
  });

  it('needs a die for a range table', () => {
    expect(failure({ ...ranged, dice: undefined })).toMatchObject({
      code: 'invalidField',
      field: 'dice'
    });
    expect(failure({ ...ranged, dice: '1d6!' }).code).toBe('unsupportedDice');
  });

  it.each([
    ['1d6', ranges([1, 6], [4, 3]), 1],
    ['1d6', ranges([0, 6]), 0],
    ['1d6', ranges([1, 7]), 0],
    ['d66', ranges([11, 17]), 0],
    ['d66', ranges([20, 66]), 0]
  ])('refuses a range that %s cannot give', (dice, entries, entry) => {
    expect(failure({ ...ranged, dice, entries })).toMatchObject({ code: 'invalidRange', entry });
  });

  it('reports the first result covered twice', () => {
    const entries = ranges([1, 3], [3, 6]);
    expect(failure({ ...ranged, entries })).toMatchObject({ code: 'overlap', entry: 1, value: 3 });
  });

  it.each([
    [ranges([2, 6]), 1],
    [ranges([1, 2], [4, 6]), 3],
    [ranges([1, 5]), 6]
  ])('reports the first result left out', (entries, value) => {
    expect(failure({ ...ranged, entries })).toMatchObject({ code: 'gap', value });
  });

  it('says where the problem is in its message', () => {
    expect(failure({ ...ranged, entries: ranges([1, 6], [2, 2]) }).message).toBe(
      'Invalid table: overlap, entry 1, value 2'
    );
  });
});

describe('parseTable links', () => {
  const linked = (entry: object, ...more: object[]) => ({
    ...weighted,
    entries: [entry, ...more]
  });

  it('keeps links, with one draw by default, and allows no text beside them', () => {
    const entry = { links: [{ table: 'foe' }, { table: 'place', times: 3, extra: 1 }] };
    expect(parseTable(linked(entry)).entries[0]).toEqual({
      weight: 1,
      text: '',
      links: [
        { table: 'foe', times: 1 },
        { table: 'place', times: 3 }
      ]
    });
  });

  it('leaves out an empty list', () => {
    expect(parseTable(linked({ text: 'x', links: [] })).entries[0]).toEqual({
      weight: 1,
      text: 'x'
    });
  });

  it.each([
    ['links', 'x'],
    ['links', [null]],
    ['links', [{ table: 3 }]],
    ['links', [{ table: 'a b' }]],
    ['links', [{ table: 'foe', times: 0 }]],
    ['links', [{ table: 'foe', times: 1.5 }]],
    ['links', [{ table: 'foe', times: TABLE_LIMITS.times + 1 }]],
    ['links', Array.from({ length: TABLE_LIMITS.links + 1 }, () => ({ table: 'foe' }))]
  ])('refuses bad %s: %j', (field, links) => {
    expect(failure(linked({ text: 'x', links }))).toMatchObject({
      code: 'invalidField',
      field,
      entry: 0
    });
  });

  it('refuses a text too long beside links', () => {
    const entry = { text: 'a'.repeat(TABLE_LIMITS.text + 1), links: [{ table: 'foe' }] };
    expect(failure(linked(entry))).toMatchObject({ code: 'invalidField', field: 'text' });
  });

  it('refuses a table whose every entry rerolls on itself', () => {
    const again = { links: [{ table: weighted.id }] };
    expect(failure(linked(again, again)).code).toBe('endlessReroll');
    expect(() => parseTable(linked(again, { text: 'x' }))).not.toThrow();
    const entries = [{ from: 1, to: 6, links: [{ table: ranged.id }] }];
    expect(failure({ ...ranged, entries }).code).toBe('endlessReroll');
  });
});
