import { describe, expect, it } from 'vitest';
import { findLoop, parseTable, rerolls, type Table } from '.';

const table = (id: string, ...links: string[]): Table =>
  parseTable({
    format: 1,
    id,
    name: id.toUpperCase(),
    mode: 'weighted',
    entries: [{ text: 'plain' }, ...links.map((link) => ({ links: [{ table: link }] }))]
  });

describe('table links', () => {
  it('knows an entry that rerolls on its own table', () => {
    const made = table('a', 'a', 'b');
    expect(made.entries.map((entry) => rerolls(entry, 'a'))).toEqual([false, true, false]);
  });

  it('finds no loop in a tree, a reroll or a link to a missing table', () => {
    const others = [table('b', 'd'), table('c', 'd'), table('d')];
    expect(findLoop(table('a', 'a', 'b', 'c', 'gone'), others)).toBeNull();
  });

  it('gives the path of the loop a table would close', () => {
    const others = [table('b', 'c'), table('c', 'a')];
    expect(findLoop(table('a', 'b'), others)).toEqual(['A', 'B', 'C', 'A']);
  });

  it('looks at the table as it would be saved, not as it was', () => {
    const others = [table('a', 'b'), table('b', 'a')];
    expect(findLoop(table('a'), others)).toBeNull();
  });

  it('ignores a loop among the other tables that does not come back', () => {
    const others = [table('b', 'c'), table('c', 'b')];
    expect(findLoop(table('a', 'b'), others)).toBeNull();
  });
});
