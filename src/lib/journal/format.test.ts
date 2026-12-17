import { describe, expect, it } from 'vitest';
import { formatText, type Format } from './format';

/** `[` and `]` mark the selection; `|` an empty one. */
function apply(marked: string, format: Format): string {
  const caret = marked.indexOf('|');
  const from = caret >= 0 ? caret : marked.indexOf('[');
  const to = caret >= 0 ? caret : marked.indexOf(']') - 1;
  const text = marked.replace(/[[\]|]/g, '');
  const { changes, selection } = formatText(text, { from, to }, format);
  let result = text;
  for (const change of [...changes].reverse()) {
    result = result.slice(0, change.from) + change.insert + result.slice(change.to);
  }
  const { from: start, to: end } = selection;
  return start === end
    ? `${result.slice(0, start)}|${result.slice(start)}`
    : `${result.slice(0, start)}[${result.slice(start, end)}]${result.slice(end)}`;
}

describe('inline formats', () => {
  it.each<[string, Format, string]>([
    ['a [word] b', 'bold', 'a **[word]** b'],
    ['a **[word]** b', 'bold', 'a [word] b'],
    ['a [**word**] b', 'bold', 'a [word] b'],
    ['a [word] b', 'italic', 'a *[word]* b'],
    ['a *[word]* b', 'italic', 'a [word] b'],
    ['a [*word*] b', 'italic', 'a [word] b'],
    // Bold is not two italics.
    ['**[word]**', 'italic', '***[word]***'],
    ['***[word]***', 'italic', '**[word]**'],
    ['***[word]***', 'bold', '*[word]*'],
    ['[**word**]', 'italic', '*[**word**]*'],
    ['a [word] b', 'code', 'a `[word]` b'],
    ['a[ word ]b', 'bold', 'a **[word]** b'],
    ['a | b', 'bold', 'a **|** b'],
    ['a **|** b', 'bold', 'a | b']
  ])('%s → %s', (text, format, expected) => {
    expect(apply(text, format)).toBe(expected);
  });
});

describe('line formats', () => {
  it.each<[string, Format, string]>([
    ['|', 'heading', '## |'],
    ['one\ntw|o', 'heading', 'one\n## tw|o'],
    ['## Ti|tle', 'heading', 'Ti|tle'],
    ['# Ti|tle', 'heading', 'Ti|tle'],
    ['[one\ntwo]\nthree', 'bullet', '- [one\n- two]\nthree'],
    ['[- one\n- two]', 'bullet', '[one\ntwo]'],
    ['[one\n\ntwo]', 'numbered', '1. [one\n\n2. two]'],
    ['[- one\n- two]', 'numbered', '1. [one\n2. two]'],
    ['[1. one\n2) two]', 'bullet', '- [one\n- two]'],
    ['|said', 'quote', '> |said'],
    ['> sa|id', 'quote', 'sa|id'],
    // The line after the selected ones is left alone.
    ['[one\n]two', 'bullet', '- [one\n]two']
  ])('%j → %s', (text, format, expected) => {
    expect(apply(text, format)).toBe(expected);
  });
});

describe('link', () => {
  const link = (text: string, from: number, to: number) => formatText(text, { from, to }, 'link');

  it('puts the selection between brackets, spaces outside', () => {
    expect(link('see Maren ', 3, 10)).toEqual({
      changes: [
        { from: 4, to: 4, insert: '[[' },
        { from: 9, to: 9, insert: ']]' }
      ],
      selection: { from: 6, to: 11 }
    });
    expect(link('', 0, 0).selection).toEqual({ from: 2, to: 2 });
  });

  it('removes the brackets around the selection', () => {
    expect(link('[[Maren]]', 2, 7)).toEqual({
      changes: [
        { from: 0, to: 2, insert: '' },
        { from: 7, to: 9, insert: '' }
      ],
      selection: { from: 0, to: 5 }
    });
  });

  it('does nothing over several lines', () => {
    expect(link('a\nb', 0, 3).changes).toEqual([]);
  });
});
