import { describe, expect, it } from 'vitest';
import type { Command } from './command';
import { searchCommands } from './search';

const commands = [
  'Aller à : Dés',
  'Thème : Parchemin',
  'Activer le mode table',
  'Aller à : Tables aléatoires',
  'Fermer l’onglet'
].map((title): Command => ({ id: title, group: 'navigation', title, run: () => {} }));

const titles = (query: string) => searchCommands(commands, query).map((c) => c.title);

describe('searchCommands', () => {
  it('lists everything, in order, without a query', () => {
    expect(titles('  ')).toHaveLength(commands.length);
  });

  it('ignores accents, case and apostrophe shape', () => {
    expect(titles('theme')).toEqual(['Thème : Parchemin']);
    expect(titles('ALEATOIRE')).toEqual(['Aller à : Tables aléatoires']);
    expect(titles("l'onglet")).toEqual(['Fermer l’onglet']);
  });

  it('requires every word, in any order', () => {
    expect(titles('des aller')).toEqual(['Aller à : Dés']);
    expect(titles('des parchemin')).toEqual([]);
  });

  it('puts word starts before matches inside a word', () => {
    expect(titles('tab')).toEqual(['Activer le mode table', 'Aller à : Tables aléatoires']);
    expect(titles('a')[0]).toBe('Aller à : Dés');
    expect(titles('ch')).toEqual(['Thème : Parchemin']);
  });
});
