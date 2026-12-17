import { describe, expect, it } from 'vitest';
import { newRoll } from '$lib/dice/history/store';
import { rollDice } from '$lib/dice/roll';
import type { OracleEntry } from '$lib/oracles/types';
import type { DrawResult } from '$lib/tables/types';
import { renderMarkdown } from './render';
import { drawBlock, oracleBlock, plain, rollBlock, type Say } from './results';

const say: Say = {
  t: (key, values) => (values ? `${key} ${Object.values(values).join('/')}` : key),
  number: String
};

/** Rolls the values given, in order. */
const roll = (notation: string, ...values: number[]) =>
  newRoll(
    notation,
    rollDice(notation, () => values.shift()!)
  );

describe('a roll', () => {
  it('keeps every die and how it counted', () => {
    expect(rollBlock(roll('3d6kh2+1d4-1', 2, 5, 6, 3), say)).toBe(
      '> **journal.result.roll** 3d6kh2+1d4-1 = **13**\n> 3d6kh2 (~~2~~, 5, 6) + 1d4 (3) − 1'
    );
  });

  it('counts successes', () => {
    expect(rollBlock(roll('3d10>=7', 8, 2, 10), say)).toBe(
      '> **journal.result.roll** 3d10>=7 = **2 dice.successes 2**\n> 3d10>=7 (**8**, 2, **10**)'
    );
  });

  it('says what exploded, and does not write a thousand dice', () => {
    expect(rollBlock(roll('2d6!', 6, 2, 5), say)).toContain('2d6! (6, 2 (dice.mark.explosion), 5)');
    const many = rollBlock(roll('100d6', ...Array<number>(100).fill(1)), say);
    expect(many).toContain('1, …)');
    expect(many.length).toBeLessThan(300);
  });
});

const entry = (more: Partial<OracleEntry>): OracleEntry => ({
  id: 'o',
  askedAt: '',
  question: '',
  ...more
});

describe('an oracle consultation', () => {
  it('keeps the question, the answer and what came with it', () => {
    const block = oracleBlock(
      entry({
        question: 'Is the *door* open?',
        answer: {
          likelihood: 'even',
          chance: 50,
          roll: 33,
          answer: 'yesBut',
          event: true,
          tension: { level: 2, roll: 4 }
        },
        meaning: { oracle: 'actionTheme', language: 'en', draws: [{ roll: 7, word: 'betray' }] },
        focus: { kind: 'thread', name: 'The map', roll: 1, outOf: 3 }
      }),
      say
    );
    expect(block.split('\n')).toEqual([
      '> **journal.result.oracle** Is the \\*door\\* open?',
      '> **oracle.answer.yesBut** — oracle.roll 33/50/oracle.likelihood.even',
      '> oracle.tension.roll 2/4',
      '> oracle.event.tension',
      '> **betray** — oracle.words.rolls 7',
      '> oracle.focus.thread — **The map** — oracle.focus.roll 1/3'
    ]);
  });

  it('keeps every part of what was generated', () => {
    const block = oracleBlock(
      entry({
        generated: {
          packName: 'p',
          name: 'NPC',
          language: 'en',
          parts: [{ name: 'Trait', text: 'sly', roll: 3, outOf: 20 }]
        }
      }),
      say
    );
    expect(block).toContain('> NPC\n> Trait — **sly** (oracle.die 20/3)');
  });
});

const drawn = (more: Partial<DrawResult>): DrawResult => ({
  tableId: 't',
  tableName: 'Encounters',
  entry: 0,
  text: 'A pedlar',
  draw: { kind: 'weighted', value: 2, outOf: 5 },
  followed: [],
  ...more
});

describe('a draw from a table', () => {
  it('keeps the way through the tables', () => {
    const sub = drawn({ tableName: 'Goods', text: 'Salt' });
    const first = drawn({
      followed: [{ kind: 'drawn', result: sub }, { kind: 'missing' }]
    });
    const block = drawBlock({ id: 'd', drawnAt: '', results: [first, drawn({})] }, say);
    expect(block.split('\n')).toEqual([
      '> **journal.result.table**',
      '> **A pedlar**',
      '> Encounters · tables.draw.weighted 2/5',
      '> ↳ **Salt**',
      '> ↳ Goods · tables.draw.weighted 2/5',
      '> ↳ tables.link.missing',
      '>',
      '> **A pedlar**',
      '> Encounters · tables.draw.weighted 2/5'
    ]);
  });
});

describe('text of a result', () => {
  it('does not turn into formatting, and keeps its links', () => {
    const html = renderMarkdown(`> ${plain('# not *a* `title` <b>')} \n\n> ${plain('1. no list')}`);
    expect(html).not.toMatch(/<h1|<em|<code|<b>|<ol/);
    expect(renderMarkdown(plain('see [[Maren]] in snake_case'))).toContain('snake_case');
    expect(plain('see [[Maren]]')).toBe('see [[Maren]]');
  });
});
