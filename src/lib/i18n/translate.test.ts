import { describe, expect, it } from 'vitest';
import { createTranslator } from './translate';

type Key = 'rolls' | 'played' | 'total' | 'hello' | 'only';

const fr = createTranslator<Key>(
  {
    locale: 'fr-CA',
    messages: {
      rolls: '{count, plural, one {# jet} other {# jets}}',
      played: 'Joué le {day, date, long}',
      total: 'Total : {value, number}',
      hello: "L’aide de {name} : l'onglet <b>"
    }
  },
  { locale: 'fr-CA', messages: {} }
);

const en = createTranslator<Key>(
  {
    locale: 'en',
    messages: {
      rolls: '{count, plural, one {# roll} other {# rolls}}',
      played: 'Played on {day, date, long}'
    }
  },
  { locale: 'fr-CA', messages: { only: '{count, plural, one {# seul} other {# seuls}}' } }
);

describe('createTranslator', () => {
  it('applies the plural rules of the locale', () => {
    expect(fr('rolls', { count: 0 })).toBe('0 jet');
    expect(fr('rolls', { count: 2 })).toBe('2 jets');
    expect(en('rolls', { count: 0 })).toBe('0 rolls');
    expect(en('rolls', { count: 1 })).toBe('1 roll');
  });

  it('formats dates and numbers in the locale', () => {
    const day = new Date(2026, 11, 12);
    expect(fr('played', { day })).toBe('Joué le 12 décembre 2026');
    expect(en('played', { day })).toBe('Played on December 12, 2026');
    expect(fr('total', { value: 1234.5 })).toMatch(/^Total : 1\s234,5$/);
  });

  it('keeps apostrophes and angle brackets as written', () => {
    expect(fr('hello', { name: 'Ada' })).toBe("L’aide de Ada : l'onglet <b>");
  });

  it('falls back with the plural rules of the fallback locale', () => {
    expect(en('only', { count: 0 })).toBe('0 seul');
  });

  it('returns the message as written when a value is missing', () => {
    expect(en('rolls')).toBe('{count, plural, one {# roll} other {# rolls}}');
  });

  it('returns the key when no catalog has it', () => {
    expect(fr('only')).toBe('only');
  });
});
