import { describe, expect, it } from 'vitest';
import { closeFence, demoteHeadings } from './nesting';

describe('headings of an entry', () => {
  it('go down under the title of the entry, six levels at most', () => {
    expect(demoteHeadings('# A\ntext # B\n## C ##\n##### D', 3)).toBe(
      '#### A\ntext # B\n##### C ##\n###### D'
    );
  });

  it('are found when underlined, quoted or listed', () => {
    expect(demoteHeadings('A\nB\n===\n\nC\n---\nend', 3)).toBe('#### A B\n\n##### C\nend');
    expect(demoteHeadings('> # Quoted\n\n- # Listed', 1)).toBe('> ## Quoted\n\n- ## Listed');
    expect(demoteHeadings('> Under\n> ---', 1)).toBe('> ### Under');
  });

  it('are left alone inside code', () => {
    const code = '```\n# not a heading\n```\n\n    # nor this';
    expect(demoteHeadings(code, 3)).toBe(code);
  });
});

describe('a block of code left open', () => {
  it('is closed', () => {
    expect(closeFence('```\ncode')).toBe('```\ncode\n```');
    expect(closeFence('text\n\n~~~~js\ncode\n~~~\n')).toBe('text\n\n~~~~js\ncode\n~~~\n~~~~');
    expect(closeFence('```')).toBe('```\n```');
  });

  it('is only the one that would reach what follows', () => {
    for (const closed of [
      '```\ncode\n```',
      '```\ncode\n`````\n',
      'text',
      '- ```\n  in a list',
      '- item\n\n  ```\n  code\n  ```',
      '> ```\n> quoted'
    ]) {
      expect(closeFence(closed), closed).toBe(closed);
    }
  });
});
