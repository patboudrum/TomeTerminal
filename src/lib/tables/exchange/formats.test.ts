import { describe, expect, it } from 'vitest';
import { parseTable } from '../parse';
import type { StoredTable } from '../library/draft';
import { parseCsv } from './csv';
import { readTables } from './read';
import { joinLinks, splitLinks } from './rows';
import { ExchangeError, PACK_LIMITS } from './types';
import { fileName, withLinked, writeTables } from './write';

const headers = { weight: 'Poids', result: 'Résultat' };

const stored = (data: object, folder = '', tags: string[] = []): StoredTable => ({
  table: parseTable({ format: 1, mode: 'weighted', ...data }),
  folder,
  tags,
  favorite: true,
  createdAt: 'then',
  updatedAt: 'then'
});

const foe = stored({ id: 'foe', name: 'Monstres', entries: [{ text: 'Orc', weight: 3 }] });
const ambush = stored(
  {
    id: 'ambush',
    name: 'Rencontres',
    mode: 'range',
    dice: 'd6',
    entries: [
      { from: 1, to: 3, text: '=1+1, "rien" | vide\nvraiment' },
      { from: 4, to: 6, text: 'Embuscade !', links: [{ table: 'foe', times: 2 }] }
    ]
  },
  'Voyage',
  ['Fantasy']
);

const failure = (name: string, text: string): ExchangeError => {
  try {
    readTables(name, text);
  } catch (error) {
    if (error instanceof ExchangeError) return error;
    throw error;
  }
  throw new Error('The file was accepted');
};

const entriesOf = (name: string, text: string) => readTables(name, text).candidates[0]!.data;

const write = (format: 'json' | 'csv' | 'md', ...tables: StoredTable[]) =>
  writeTables({ format, tables, locale: 'fr-CA', headers });

describe('links written as text', () => {
  it('are taken off the end only', () => {
    expect(splitLinks('Voir [[Bob]] au port [[Butin]] [[Lieux]] x3')).toEqual({
      text: 'Voir [[Bob]] au port',
      links: [
        { name: 'Butin', times: 1 },
        { name: 'Lieux', times: 3 }
      ]
    });
    expect(splitLinks('[[Butin]] ×2')).toEqual({ text: '', links: [{ name: 'Butin', times: 2 }] });
    expect(splitLinks(' rien ')).toEqual({ text: 'rien', links: [] });
  });

  it('are written by name, without those of unknown tables', () => {
    const links = [
      { table: 'a', times: 2 },
      { table: 'b', times: 1 }
    ];
    expect(joinLinks('x', links, (id) => (id === 'a' ? 'A' : undefined))).toBe('x [[A]] ×2');
    expect(joinLinks('x', undefined, () => undefined)).toBe('x');
    expect(joinLinks('', links, () => 'B')).toBe('[[B]] ×2 [[B]]');
  });
});

describe('JSON packs', () => {
  it('keep everything but the favorite', () => {
    const read = readTables('pack.json', write('json', ambush, foe));
    expect(read.locale).toBe('fr-CA');
    expect(read.candidates).toMatchObject([
      { folder: 'Voyage', tags: ['Fantasy'], data: ambush.table },
      { folder: '', tags: [], data: foe.table }
    ]);
    expect(write('json', ambush)).not.toContain('favorite');
  });

  it('accept a table written by hand, on its own', () => {
    const read = readTables('x.json', '{"name":"d","dice":"d6","entries":[]}');
    expect(read.candidates[0]!.data).toMatchObject({ mode: 'range' });
    expect(entriesOf('x.json', '\uFEFF{"name":"w","entries":[]}')).toMatchObject({
      mode: 'weighted'
    });
  });

  it.each([
    ['unreadable', '{'],
    ['unreadable', '[1]'],
    ['unreadable', '{"name":"x"}'],
    ['unreadable', '{"kind":"tome-terminal/tables","tables":3}'],
    ['unreadable', '{"kind":"tome-terminal/tables","tables":[3]}'],
    ['unsupportedFormat', '{"kind":"tome-terminal/tables","format":2,"tables":[]}'],
    ['noTables', '{"kind":"tome-terminal/tables","tables":[]}']
  ])('refuse with %s: %s', (code, text) => {
    expect(failure('x.json', text).code).toBe(code);
  });

  it('bound the number of tables', () => {
    const tables = Array.from({ length: PACK_LIMITS.tables + 1 }, () => ({}));
    const text = JSON.stringify({ kind: 'tome-terminal/tables', tables });
    expect(failure('x.json', text).code).toBe('tooManyTables');
  });
});

describe('CSV', () => {
  it('comes back as it left', () => {
    const csv = write('csv', ambush, foe);
    expect(csv).toContain("'=1+1");
    const read = entriesOf('Rencontres.csv', csv);
    expect(read).toMatchObject({
      name: 'Rencontres',
      mode: 'range',
      dice: '1d6',
      entries: [
        { from: 1, to: 3, text: '=1+1, "rien" | vide\nvraiment', links: [] },
        // The link is by name: the other table is not in this file.
        { from: 4, to: 6, text: 'Embuscade !', links: [{ name: 'Monstres', times: 2 }] }
      ]
    });
    expect(entriesOf('Monstres.csv', write('csv', foe))).toMatchObject({
      mode: 'weighted',
      entries: [{ weight: 3, text: 'Orc' }]
    });
  });

  it('writes a range of one result as that result', () => {
    const coin = stored({
      id: 'coin',
      name: 'Pièce',
      mode: 'range',
      dice: 'd2',
      entries: [
        { from: 1, text: 'pile' },
        { from: 2, text: 'face' }
      ]
    });
    expect(write('csv', coin)).toBe('\uFEFF1d2,Résultat\r\n1,pile\r\n2,face\r\n');
  });

  it('reads the semicolon and tab of spreadsheets, with their line numbers', () => {
    expect(parseCsv('\uFEFFa;b\r\n\r\n"c\nd";e\r\nf')).toEqual([
      { cells: ['a', 'b'], line: 1 },
      { cells: ['c\nd', 'e'], line: 3 },
      { cells: ['f'], line: 5 }
    ]);
    expect(parseCsv('a\tb')[0]!.cells).toEqual(['a', 'b']);
  });

  it('reads ranges, the hundred written 00, and a blank weight', () => {
    expect(entriesOf('t.csv', 'd100;Résultat\n01-95;a\n96–00;b')).toMatchObject({
      entries: [
        { from: 1, to: 95 },
        { from: 96, to: 100 }
      ]
    });
    expect(entriesOf('t.csv', 'weight,text\n,a')).toMatchObject({ entries: [{ weight: 1 }] });
  });

  it('reads a single column as a list, with or without a header', () => {
    expect(entriesOf('t.csv', 'Résultat\nOrc\nElfe')).toMatchObject({
      mode: 'weighted',
      entries: [{ text: 'Orc' }, { text: 'Elfe' }]
    });
    expect(entriesOf('t.tsv', 'Orc\nElfe')).toMatchObject({
      entries: [{ text: 'Orc' }, { text: 'Elfe' }]
    });
  });

  it.each([
    ['noHeader', 'Nom,Âge\na,2', 1],
    ['noHeader', 'Nom,Résultat\na,b', 1],
    ['badValue', 'd6,Résultat\nun,a', 2],
    ['badValue', 'poids,texte\n1.5,a', 2],
    ['noTables', '\n\n', undefined]
  ])('refuses with %s', (code, text, line) => {
    expect(failure('t.csv', text)).toMatchObject({ code, line });
  });
});

describe('Markdown', () => {
  it('comes back as it left, links included', () => {
    const read = readTables('pack.md', write('md', ambush, foe));
    expect(read.failures).toEqual([]);
    expect(read.candidates.map((c) => c.data)).toMatchObject([
      {
        name: 'Rencontres',
        dice: '1d6',
        entries: [
          { text: '=1+1, "rien" | vide\nvraiment' },
          { text: 'Embuscade !', links: [{ name: 'Monstres', times: 2 }] }
        ]
      },
      { name: 'Monstres', entries: [{ weight: 3, text: 'Orc' }] }
    ]);
  });

  it('reads lists, with weights, and ignores the prose', () => {
    const text = '# Titre\nUn mot.\n\n## Butin\nNotes :\n- 3× Or\n* Gemme [[Gemmes]]\n1. Rien\n';
    const read = readTables('x.md', text);
    expect(read.candidates.map((c) => c.data)).toEqual([
      {
        name: 'Butin',
        mode: 'weighted',
        entries: [
          { weight: 3, text: 'Or', links: [] },
          { weight: 1, text: 'Gemme', links: [{ name: 'Gemmes', times: 1 }] },
          { weight: 1, text: 'Rien', links: [] }
        ]
      }
    ]);
  });

  it('names a list without a heading after its file', () => {
    expect(entriesOf('Rumeurs.txt', '- a')).toMatchObject({ name: 'Rumeurs' });
  });

  it('reports a bad table and keeps the others', () => {
    const read = readTables('x.md', '# A\n| x | y |\n|---|---|\n| 1 | 2 |\n# B\n- b');
    expect(read.candidates).toHaveLength(1);
    expect(read.failures).toMatchObject([{ name: 'A', error: { code: 'noHeader' } }]);
  });

  it.each(['x.md', 'x.pdf', 'x'])('refuses a %s without tables', (name) => {
    expect(failure(name, 'rien').code).toMatch(/noTables|unreadable/);
  });
});

describe('export', () => {
  it('takes along the linked tables, once each', () => {
    const back = stored({ id: 'foe', name: 'Monstres', entries: [{ text: 'x' }] });
    const chain = stored({
      id: 'a',
      name: 'A',
      entries: [{ links: [{ table: 'ambush' }] }, { text: 'x' }]
    });
    expect(withLinked([chain], [chain, ambush, back]).map((s) => s.table.id)).toEqual([
      'a',
      'ambush',
      'foe'
    ]);
    expect(withLinked([chain], [chain])).toEqual([chain]);
  });

  it.each([
    ['Météo', 'Météo.csv'],
    ['a/b: c?', 'a b c.csv'],
    ['..', 'tables.csv'],
    ['x'.repeat(100), `${'x'.repeat(80)}.csv`]
  ])('names the file of %s', (name, expected) => {
    expect(fileName(name, 'csv')).toBe(expected);
  });
});
