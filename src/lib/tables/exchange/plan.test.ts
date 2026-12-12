import { describe, expect, it } from 'vitest';
import { parseTable } from '../parse';
import type { StoredTable } from '../library/draft';
import { planImport, type ImportOptions } from './plan';
import { readTables } from './read';
import type { ReadResult } from './types';
import { writeTables } from './write';

const stored = (id: string, name: string, ...entries: object[]): StoredTable => ({
  table: parseTable({ format: 1, id, name, mode: 'weighted', entries }),
  folder: 'Voyage',
  tags: ['Fantasy'],
  favorite: true,
  createdAt: 'then',
  updatedAt: 'then'
});

const foe = stored('foe', 'Monstres', { text: 'Orc' });
const ambush = stored('ambush', 'Rencontres', { links: [{ table: 'foe', times: 2 }] });

const pack = (...tables: StoredTable[]): ReadResult =>
  readTables(
    'p.json',
    writeTables({ format: 'json', tables, locale: 'en', headers: { weight: 'w', result: 'r' } })
  );

const plan = (read: ReadResult, library: StoredTable[], options: Partial<ImportOptions> = {}) => {
  let count = 0;
  return planImport(
    read,
    library,
    { folder: '', tags: '', conflict: 'copy', ...options },
    (name) => `${name} (copie)`,
    [],
    new Date('2026-01-01T00:00:00Z'),
    () => `new-${++count}`
  );
};

const md = (text: string) => readTables('x.md', text);

describe('import plan', () => {
  it('adds the tables of a pack under their ids, filed as it says', () => {
    const result = plan(pack(ambush, foe), []);
    expect(result.added.map((s) => [s.table.id, s.folder, s.tags, s.favorite])).toEqual([
      ['ambush', 'Voyage', ['Fantasy'], false],
      ['foe', 'Voyage', ['Fantasy'], false]
    ]);
    expect(result).toMatchObject({ existing: 0, missing: 0, loop: null, failures: [] });
  });

  it('puts them in the folder asked for, with the tags added', () => {
    const [added] = plan(pack(foe), [], { folder: ' Pack ', tags: 'fantasy, Importé' }).added;
    expect(added).toMatchObject({ folder: 'Pack', tags: ['Fantasy', 'Importé'] });
  });

  it('leaves alone what is identical, in both modes', () => {
    for (const conflict of ['copy', 'replace'] as const) {
      expect(plan(pack(foe), [foe], { conflict })).toMatchObject({
        added: [],
        replaced: [],
        existing: 1,
        unchanged: ['Monstres']
      });
    }
  });

  it('keeps both, the copies linking to each other', () => {
    const newer = stored('foe', 'Monstres', { text: 'Dragon' });
    const result = plan(pack(ambush, newer), [ambush, foe]);
    expect(result.added.map((s) => [s.table.id, s.table.name])).toEqual([
      ['new-1', 'Rencontres (copie)'],
      ['new-2', 'Monstres (copie)']
    ]);
    expect(result.added[0]!.table.entries[0]!.links).toEqual([{ table: 'new-2', times: 2 }]);
    expect(result.replaced).toEqual([]);
  });

  it('replaces under the same id, keeping the favorite and the creation date', () => {
    const newer = { ...stored('foe', 'Monstres', { text: 'Dragon' }), folder: '', tags: [] };
    const result = plan(pack(newer), [foe], { conflict: 'replace' });
    expect(result.replaced).toMatchObject([
      {
        before: foe,
        after: { favorite: true, createdAt: 'then', folder: 'Voyage', tags: ['Fantasy'] }
      }
    ]);
    expect(result.added).toEqual([]);
  });

  it('matches a file without ids by name', () => {
    const result = plan(md('# Monstres\n- Dragon'), [foe], { conflict: 'replace' });
    expect(result.replaced.map((r) => r.after.table.id)).toEqual(['foe']);
    // Two tables of that name: which one is unknown, so neither.
    const twins = [foe, stored('foe2', 'Monstres', { text: 'x' })];
    expect(plan(md('# Monstres\n- Dragon'), twins)).toMatchObject({ existing: 0 });
  });

  it('does not let two tables of a file stand for the same one', () => {
    const result = plan(md('# Monstres\n- a\n# Monstres\n- b'), [foe], { conflict: 'replace' });
    expect(result.replaced).toHaveLength(1);
    expect(result.added.map((s) => s.table.id)).toEqual(['new-1']);
  });

  it('gives a new id to a table of the file whose id is taken by another', () => {
    const result = plan(pack(foe, foe), []);
    expect(result.added.map((s) => s.table.id)).toEqual(['foe', 'new-1']);
  });

  it('settles named links within the file, then in the library', () => {
    const text = '# A\n- [[B]]\n- [[Monstres]] ×3\n- x\n# B\n- b';
    const [a] = plan(md(text), [foe]).added;
    expect(a!.table.entries.map((entry) => entry.links)).toEqual([
      [{ table: 'new-2', times: 1 }],
      [{ table: 'foe', times: 3 }],
      undefined
    ]);
  });

  it('keeps a single draw without its count, and refuses a table without a name', () => {
    expect(plan(md('# A\n- [[Z]]'), []).added[0]!.table.entries[0]!.text).toBe('[[Z]]');
    expect(plan(readTables('x.json', '{"entries":[{"text":"a"}]}'), []).failures).toMatchObject([
      { name: '', error: { field: 'name' } }
    ]);
  });

  it('does not guess between two tables of the same name', () => {
    const result = plan(md('# A\n- [[B]]\n# B\n- x\n# B\n- y'), []);
    expect(result.unresolved).toEqual(['B']);
  });

  it('keeps in the text a link it cannot settle', () => {
    const result = plan(md('# A\n- Butin [[Nulle part]] ×2'), []);
    expect(result.unresolved).toEqual(['Nulle part']);
    expect(result.added[0]!.table.entries[0]).toEqual({
      weight: 1,
      text: 'Butin [[Nulle part]] ×2'
    });
  });

  it('counts the links to tables that are nowhere', () => {
    expect(plan(pack(ambush), []).missing).toBe(1);
    expect(plan(pack(ambush), [foe]).missing).toBe(0);
  });

  it('refuses an invalid table and keeps the others', () => {
    const result = plan(md('# A\n| d6 | Résultat |\n|--|--|\n| 1 | a |\n# B\n- b'), []);
    expect(result.added.map((s) => s.table.name)).toEqual(['B']);
    expect(result.failures).toMatchObject([{ name: 'A', error: { code: 'gap', value: 2 } }]);
  });

  it('refuses a table filed beyond the limits', () => {
    for (const options of [{ folder: 'x'.repeat(61) }, { tags: 'x'.repeat(31) }]) {
      expect(plan(pack(foe), [], options).failures).toMatchObject([
        { error: { code: 'badFiling' } }
      ]);
    }
  });

  it('survives entries that are not a list, or not entries', () => {
    const read = readTables('x.json', '{"name":"x","entries":[null,{"links":[null]}]}');
    expect(plan(read, []).failures).toHaveLength(1);
    const none: ReadResult = {
      candidates: [{ data: { name: 'y', mode: 'weighted' }, folder: '', tags: [] }],
      failures: []
    };
    expect(plan(none, []).failures).toHaveLength(1);
  });

  it('draws its own ids and dates when none are given', () => {
    const options = { folder: '', tags: '', conflict: 'copy' as const };
    const [added] = planImport(md('- a'), [], options, (name) => name).added;
    expect(added!.table.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(Date.parse(added!.createdAt)).not.toBeNaN();
  });

  it('does not copy a table identical to the one it links to, in a pack imported again', () => {
    expect(plan(pack(ambush, foe), [ambush, foe])).toMatchObject({
      added: [],
      unchanged: ['Rencontres', 'Monstres']
    });
  });

  it('copies too what links to a copied table', () => {
    const newer = stored('foe', 'Monstres', { text: 'Dragon' });
    const top = stored('top', 'Haut', { links: [{ table: 'ambush' }] });
    const result = plan(pack(top, ambush, newer), [top, ambush, foe]);
    expect(result.added.map((s) => s.table.name)).toEqual([
      'Haut (copie)',
      'Rencontres (copie)',
      'Monstres (copie)'
    ]);
    expect(result.added[0]!.table.entries[0]!.links![0]!.table).toBe(result.added[1]!.table.id);
  });

  it('files an identical table again only when replacing', () => {
    expect(plan(pack(foe), [foe], { folder: 'Ailleurs' }).added).toEqual([]);
    const result = plan(pack(foe), [foe], { folder: 'Ailleurs', conflict: 'replace' });
    expect(result.replaced.map((r) => r.after.folder)).toEqual(['Ailleurs']);
  });

  it('never takes a reserved id', () => {
    const result = planImport(
      pack(ambush, foe),
      [],
      { folder: '', tags: '', conflict: 'copy' },
      (name) => name,
      ['foe']
    );
    const [first, second] = result.added;
    expect(second!.table.id).not.toBe('foe');
    expect(first!.table.entries[0]!.links![0]!.table).toBe(second!.table.id);
  });

  it('says which loop the import would close', () => {
    const back = stored('foe', 'Monstres', { links: [{ table: 'ambush' }] }, { text: 'x' });
    const result = plan(pack(back), [ambush, foe], { conflict: 'replace' });
    expect(result.loop).toEqual(['Monstres', 'Rencontres', 'Monstres']);
  });
});
