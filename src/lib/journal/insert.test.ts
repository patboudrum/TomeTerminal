import { describe, expect, it } from 'vitest';
import { appendBlock, insertBlock } from './insert';

const insert = (text: string, from: number, to = from) => {
  const { change, cursor } = insertBlock(text, from, to, '> x');
  const result = text.slice(0, change.from) + change.insert + text.slice(change.to);
  return `${result.slice(0, cursor)}|${result.slice(cursor)}`;
};

describe('inserting a block', () => {
  it('stands alone, with the cursor after it', () => {
    expect(insert('', 0)).toBe('> x\n\n|');
    expect(insert('abc', 3)).toBe('abc\n\n> x\n\n|');
    expect(insert('abcdef', 3)).toBe('abc\n\n> x\n\n|def');
  });

  it('adds no more blank lines than needed', () => {
    expect(insert('abc\n\ndef', 5)).toBe('abc\n\n> x\n\n|def');
    expect(insert('abc\n\ndef', 3)).toBe('abc\n\n> x\n\n|def');
    expect(insert('abc\n', 4)).toBe('abc\n\n> x\n\n|');
  });

  it('replaces the selection', () => {
    expect(insert('a old b', 2, 5)).toBe('a \n\n> x\n\n| b');
  });

  it('only adds when appending, one block after the other', () => {
    const once = appendBlock('abc', '> x');
    expect(once).toBe('abc\n\n> x\n\n');
    expect(appendBlock(once, '> y')).toBe('abc\n\n> x\n\n> y\n\n');
  });
});
