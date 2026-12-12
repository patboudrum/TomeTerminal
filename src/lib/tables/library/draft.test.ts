import { describe, expect, it } from 'vitest';
import {
  checkDraft,
  copyOf,
  draftFrom,
  FILING_LIMITS,
  fromDraft,
  newDraft,
  newLink,
  nextEntry,
  splitTags,
  type TableDraft
} from './draft';

const row = (values: Partial<TableDraft['entries'][number]>) => ({
  ...newDraft().entries[0]!,
  key: crypto.randomUUID(),
  ...values
});

const draft = (values: Partial<TableDraft> = {}): TableDraft => ({
  ...newDraft(),
  name: ' Météo ',
  entries: [row({ weight: '3', text: 'Clair' }), row({ weight: '', text: 'Pluie' })],
  ...values
});

const ranged = (dice: string, ...rows: [string, string][]) =>
  draft({
    mode: 'range',
    dice,
    entries: rows.map(([from, to]) => row({ from, to, text: `${from}+` }))
  });

const code = (value: TableDraft) => {
  const problem = checkDraft(value);
  return problem?.kind === 'table' ? problem.error.code : problem?.kind;
};

describe('table drafts', () => {
  it('starts as a new weighted table with one empty row, hence not yet valid', () => {
    const made = newDraft();
    expect(made).toMatchObject({ isNew: true, mode: 'weighted', entries: [{ weight: '1' }] });
    expect(code(made)).toBe('invalidField');
    expect(newDraft().id).not.toBe(made.id);
  });

  it('becomes a table filed as typed', () => {
    const now = new Date('2026-01-02T03:04:05Z');
    const made = draft({ folder: ' Voyage ', tags: 'mer, Ciel,, ciel ' });
    expect(fromDraft(made, undefined, now)).toEqual({
      table: {
        format: 1,
        id: made.id,
        name: 'Météo',
        mode: 'weighted',
        entries: [
          { weight: 3, text: 'Clair' },
          { weight: 1, text: 'Pluie' }
        ]
      },
      folder: 'Voyage',
      tags: ['mer', 'Ciel'],
      favorite: false,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString()
    });
  });

  it('keeps the favorite and the creation date of the table it edits', () => {
    const before = { ...fromDraft(draft()), favorite: true, createdAt: 'long ago' };
    const after = fromDraft({ ...draftFrom(before), name: 'Ciel' }, before);
    expect(after).toMatchObject({ favorite: true, createdAt: 'long ago' });
    expect(after.table).toEqual({ ...before.table, name: 'Ciel' });
  });

  it('reads back a range table as it was typed', () => {
    const before = fromDraft(ranged('d6', ['1', '5'], ['6', '']));
    const reopened = draftFrom(before);
    expect(reopened).toMatchObject({ isNew: false, mode: 'range', dice: '1d6' });
    expect(reopened.entries.map(({ from, to }) => [from, to])).toEqual([
      ['1', '5'],
      ['6', '']
    ]);
    expect(fromDraft(reopened, before).table).toEqual(before.table);
  });

  it.each([
    ['invalidField', draft({ name: ' ' })],
    ['invalidField', draft({ entries: [row({ weight: 'x', text: 'a' })] })],
    ['noEntries', draft({ entries: [] })],
    ['gap', ranged('d6', ['1', '5'])],
    ['invalidField', ranged('d6', ['', '6'])],
    ['invalidDice', ranged('6', ['1', '6'])],
    ['folder', draft({ folder: 'x'.repeat(FILING_LIMITS.folder + 1) })],
    ['tags', draft({ tags: 'x'.repeat(FILING_LIMITS.tag + 1) })],
    ['tags', draft({ tags: 'a,b,c,d,e,f,g,h,i,j,k' })]
  ])('refuses with %s', (expected, value) => {
    expect(code(value)).toBe(expected);
    expect(() => fromDraft(value)).toThrow('Invalid table');
  });

  it('starts a new row of a range table at the first free result', () => {
    expect(nextEntry(ranged('d6', ['1', '3'])).from).toBe('4');
    expect(nextEntry(ranged('d6', ['2', ''])).from).toBe('1');
    expect(nextEntry(ranged('d66', ['11', '16'])).from).toBe('21');
    expect(nextEntry(ranged('d6', ['1', '6'])).from).toBe('');
    expect(nextEntry(ranged('?', ['1', '3'])).from).toBe('');
    expect(nextEntry(draft()).from).toBe('');
  });

  it('copies a table under another identity, outside the favorites', () => {
    const original = { ...fromDraft(draft({ folder: 'Voyage' })), favorite: true };
    const copy = copyOf(original, 'copy-1', 'Météo (copie)');
    expect(copy).toMatchObject({ folder: 'Voyage', favorite: false });
    expect(copy.table).toEqual({ ...original.table, id: 'copy-1', name: 'Météo (copie)' });
  });

  it('splits tags on commas', () => {
    expect(splitTags(' , a ,B,b')).toEqual(['a', 'B']);
  });
});

describe('table drafts with links', () => {
  const linking = (table: string, times = '2') =>
    draft({
      entries: [row({ text: '', links: [{ ...newLink(table), times }] }), row({ text: 'Rien' })]
    });

  it('keeps links through saving and reopening, and allows no text beside them', () => {
    const before = fromDraft(linking('foe'));
    expect(before.table.entries[0]).toMatchObject({
      text: '',
      links: [{ table: 'foe', times: 2 }]
    });
    const reopened = draftFrom(before);
    expect(reopened.entries[0]!.links).toMatchObject([{ table: 'foe', times: '2' }]);
    expect(fromDraft(reopened, before).table).toEqual(before.table);
  });

  it('draws once when the number is left blank', () => {
    expect(fromDraft(linking('foe', '')).table.entries[0]!.links).toEqual([
      { table: 'foe', times: 1 }
    ]);
  });

  it.each(['', 'foe'])('refuses a link to "%s" with a bad number or table', (table) => {
    expect(code(linking(table, 'x'))).toBe('invalidField');
  });

  it('refuses links that would loop through other tables', () => {
    const value = linking('b');
    const b = fromDraft({ ...linking(value.id), name: 'B' }).table;
    const other = { ...b, id: 'b' };
    expect(checkDraft(value)).toBeNull();
    expect(checkDraft(value, [other])).toEqual({ kind: 'loop', path: ['Météo', 'B', 'Météo'] });
  });

  it('makes a copy reroll on itself, not on the original', () => {
    const value = linking('x');
    value.entries[0]!.links.unshift(newLink(value.id));
    const copy = copyOf(fromDraft(value), 'copy-1', 'Copie');
    expect(copy.table.entries[0]!.links).toEqual([
      { table: 'copy-1', times: 1 },
      { table: 'x', times: 2 }
    ]);
  });
});
