import { describe, expect, it } from 'vitest';
import { consult, inspire, QUESTION_LIMIT } from './index';

const always = (value: number) => () => value;

describe('consult', () => {
  it('keeps the question and the answer', () => {
    const entry = consult('  La porte est ouverte ?  ', 'even', 'fr-CA', always(12));
    expect(entry.question).toBe('La porte est ouverte ?');
    expect(entry.answer?.answer).toBe('yes');
    expect(entry).not.toHaveProperty('meaning');
    expect(Date.parse(entry.askedAt)).not.toBeNaN();
  });

  it('draws the words of an event with the answer', () => {
    const entry = consult('', 'even', 'en', always(11));
    expect(entry.answer?.event).toBe(true);
    expect(entry.meaning?.oracle).toBe('actionTheme');
    expect(entry.meaning?.draws.map(({ roll }) => roll)).toEqual([11, 11]);
  });

  it('bounds the question, and gives each entry its own identity', () => {
    const [first, second] = [1, 2].map(() => consult('a'.repeat(600), 'likely', 'en'));
    expect(first!.question).toHaveLength(QUESTION_LIMIT);
    expect(first!.id).not.toBe(second!.id);
  });
});

describe('inspire', () => {
  it('gives words without an answer', () => {
    const entry = inspire('Qui frappe ?', 'traitSubject', 'fr-CA');
    expect(entry.question).toBe('Qui frappe ?');
    expect(entry.meaning?.oracle).toBe('traitSubject');
    expect(entry).not.toHaveProperty('answer');
  });
});
