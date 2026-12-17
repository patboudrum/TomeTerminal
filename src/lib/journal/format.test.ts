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
