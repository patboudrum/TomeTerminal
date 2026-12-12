import { describe, expect, it } from 'vitest';
import { fromDraft, newDraft, type StoredTable } from './draft';
import { folderNames, groupTables, sortTables } from './view';

function table(name: string, folder = '', tags = '', text = 'x'): StoredTable {
  const draft = newDraft();
  draft.entries[0]!.text = text;
  return fromDraft({ ...draft, name, folder, tags });
}

const tables = [
  table('Zèbre'),
  table('Épaves', 'Mer', 'épave'),
  { ...table('Vents', 'Mer'), favorite: true },
  table('Ruelles', 'Ville', '', 'Un chat gris')
];

const shown = (query: string, favoritesOnly = false) =>
  groupTables(tables, { query, favoritesOnly }, 'fr-CA').map(({ folder, tables }) => [
    folder,
    tables.map((stored) => stored.table.name)
  ]);

describe('table list', () => {
  it('groups by folder, favorites first, and keeps the unfiled ones last', () => {
    expect(shown('')).toEqual([
      ['Mer', ['Vents', 'Épaves']],
      ['Ville', ['Ruelles']],
      ['', ['Zèbre']]
    ]);
  });

  it.each([
    ['zebre', [['', ['Zèbre']]]],
    ['EPAVE', [['Mer', ['Épaves']]]],
    ['mer vent', [['Mer', ['Vents']]]],
    ['chat', [['Ville', ['Ruelles']]]],
    ['rien', []]
  ])('finds %s in the name, folder, tags or entries, whatever the accents', (query, groups) => {
    expect(shown(query)).toEqual(groups);
  });

  it('can show the favorites only', () => {
    expect(shown('', true)).toEqual([['Mer', ['Vents']]]);
  });

  it('lists each folder once, by name', () => {
    expect(folderNames(tables, 'fr-CA')).toEqual(['Mer', 'Ville']);
    expect(sortTables(tables, 'fr-CA')[0]!.table.name).toBe('Vents');
  });
});
