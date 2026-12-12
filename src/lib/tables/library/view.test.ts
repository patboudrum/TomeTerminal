import { describe, expect, it } from 'vitest';
import { fromDraft, newDraft, type StoredTable } from './draft';
import {
  filterByTags,
  folderNames,
  groupTables,
  isChecked,
  sortTables,
  tagNames,
  toggleTag,
  UNTAGGED
} from './view';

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
  groupTables(tables, { query, favoritesOnly, tags: [] }, 'fr-CA').map(({ folder, tables }) => [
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

describe('tag filter', () => {
  const places = [
    table('Météo', '', 'Général'),
    table('Donjons', '', 'fantasy'),
    table('Bars', '', 'Cyberpunk'),
    table('Ruines', '', 'Fantasy, général'),
    table('Vrac')
  ];
  const names = (checked: string[]) =>
    filterByTags(places, checked).map((stored) => stored.table.name);

  it('lists each tag once, whatever its case, and the untagged tables last', () => {
    expect(tagNames(places, 'fr-CA')).toEqual(['Cyberpunk', 'fantasy', 'Général', UNTAGGED]);
    expect(tagNames(places.slice(0, 3), 'fr-CA')).toEqual(['Cyberpunk', 'fantasy', 'Général']);
  });

  it('shows every table while nothing is checked', () => {
    expect(names([])).toHaveLength(5);
  });

  it('shows the tables carrying one of the checked tags', () => {
    expect(names(['Général', 'Fantasy'])).toEqual(['Météo', 'Donjons', 'Ruines']);
    expect(names([UNTAGGED])).toEqual(['Vrac']);
  });

  it('ignores a checked tag that no table carries any more', () => {
    expect(names(['Horreur'])).toHaveLength(5);
    expect(names(['Horreur', 'cyberpunk'])).toEqual(['Bars']);
  });

  it('checks and unchecks a tag, whatever its case', () => {
    expect(toggleTag(['Fantasy'], 'Général')).toEqual(['Fantasy', 'Général']);
    expect(toggleTag(['Fantasy', 'Général'], 'fantasy')).toEqual(['Général']);
    expect(isChecked(['Fantasy'], 'fantasy')).toBe(true);
  });

  it('combines with the search', () => {
    const found = groupTables(
      places,
      { query: 'ru', favoritesOnly: false, tags: ['Cyberpunk'] },
      'fr-CA'
    );
    expect(found).toEqual([]);
  });
});
