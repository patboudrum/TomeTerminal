import { describe, expect, it } from 'vitest';
import { setLocale, t } from '$lib/i18n';
import { TableError } from '../errors';
import { ExchangeError, type ExchangeErrorCode } from '../exchange/types';
import { checkDraft, newDraft, type TableDraft } from '../library/draft';
import type { DrawResult } from '../types';
import { drawnEntries, importMessage, problemField, problemMessage, rangeLabel } from './present';

const draft = (values: Partial<TableDraft>, ...rows: [string, string, string][]): TableDraft => ({
  ...newDraft(),
  name: 'x',
  ...values,
  entries: rows.map(([from, to, text]) => ({
    key: from + to,
    weight: from,
    from,
    to,
    text,
    links: []
  }))
});

const ranged = (dice: string, ...rows: [string, string, string][]) =>
  draft({ mode: 'range', dice }, ...rows);

describe('table presentation', () => {
  it('writes a single result alone and a range with a dash', () => {
    expect(rangeLabel({ from: 4, to: 4 })).toBe('4');
    expect(rangeLabel({ from: 1, to: 3 })).toBe('1–3');
  });

  it.each([
    [draft({ name: '' }, ['1', '', 'a']), 'name', 'Donner un nom'],
    [draft({}, ['1', '', 'a'], ['0', '', 'b']), 'weight-1', 'Entrée 2 : le poids'],
    [draft({}, ['1', '', ' ']), 'text-0', 'Entrée 1 : écrire un résultat'],
    [draft({}), undefined, 'au moins une entrée'],
    [ranged('d6', ['1', '7', 'a']), 'from-0', 'Entrée 1 : cette plage'],
    [ranged('d6', ['1', 'x', 'a']), 'to-0', 'Entrée 1 : « À »'],
    [ranged('d6', ['1', '6', 'a'], ['2', '', 'b']), 'from-1', 'le résultat 2 est déjà couvert'],
    [ranged('d6', ['1', '5', 'a']), undefined, 'le résultat 6'],
    [ranged('d6!', ['1', '6', 'a']), 'dice', 'ne convient pas'],
    [ranged('2d', ['1', '6', 'a']), 'dice', 'manque un nombre'],
    [draft({ folder: 'x'.repeat(61) }, ['1', '', 'a']), 'folder', 'dossier trop long'],
    [draft({ tags: 'x'.repeat(31) }, ['1', '', 'a']), 'tags', 'étiquette']
  ])('says what to put right, and where (%#)', (value, field, text) => {
    setLocale('fr-CA');
    const problem = checkDraft(value)!;
    expect(problemField(problem)).toBe(field);
    const { key, values } = problemMessage(problem);
    expect(t(key, values)).toContain(text);
  });
});

describe('drawn entries', () => {
  const result = (tableId: string, entry: number, ...inside: DrawResult[]): DrawResult => ({
    tableId,
    tableName: tableId,
    entry,
    text: `e${entry}`,
    draw: { kind: 'weighted', value: 1, outOf: 1 },
    followed: [{ kind: 'missing' }, ...inside.map((r) => ({ kind: 'drawn' as const, result: r }))]
  });

  it('finds them in every draw and through links', () => {
    const results = [result('a', 0, result('b', 1, result('a', 2))), result('a', 1)];
    expect([...drawnEntries(results, 'a', ['e0', 'e1', 'e2'])]).toEqual([0, 2, 1]);
  });

  it('forgets an entry that has changed since', () => {
    expect(drawnEntries([result('a', 0)], 'a', ['other']).size).toBe(0);
  });
});

describe('problems with links', () => {
  it('gives the path of a loop, and points at the links of an entry', () => {
    setLocale('fr-CA');
    const { key, values } = problemMessage({ kind: 'loop', path: ['A', 'B', 'A'] });
    expect(t(key, values)).toBe('Ces renvois forment une boucle : A → B → A.');
    const value = draft({}, ['1', '', 'a']);
    value.entries[0]!.links.push({ key: 'l', table: '', times: '1' });
    expect(problemField(checkDraft(value)!)).toBe('links-0');
  });
});

describe('import problems', () => {
  const codes: ExchangeErrorCode[] = [
    'unreadable',
    'unsupportedFormat',
    'noTables',
    'tooManyTables',
    'noHeader',
    'badValue',
    'badFiling'
  ];
  const problems = [
    ...codes.map((code) => new ExchangeError(code, 3)),
    new TableError('gap', { value: 2 }),
    'tooLarge',
    'permission denied'
  ];

  it.each(['fr-CA', 'en'])('all have a message in %s', (locale) => {
    setLocale(locale);
    for (const problem of problems) {
      const { key, values } = importMessage(problem);
      expect(t(key, values)).not.toBe(key);
    }
  });

  it('give the line when there is one', () => {
    expect(importMessage(new ExchangeError('badValue', 3)).values).toEqual({ line: 3 });
    expect(importMessage(new ExchangeError('noTables')).values).toBeUndefined();
  });
});
