import { describe, expect, it } from 'vitest';
import { LOCALES, REFERENCE_LOCALE } from '$lib/i18n/catalogs';
import { drawMeaning, MEANING_ORACLES, WORD_LISTS } from './index';

describe('word lists', () => {
  it('exist in every language of the interface', () => {
    expect(Object.keys(WORD_LISTS).sort()).toEqual(LOCALES);
  });

  it.each(LOCALES)('have two columns of 100 different words per oracle in %s', (locale) => {
    const lists = WORD_LISTS[locale]!;
    expect(Object.keys(lists)).toEqual(MEANING_ORACLES);
    for (const oracle of MEANING_ORACLES) {
      expect(lists[oracle]).toHaveLength(2);
      for (const words of lists[oracle]) {
        expect(words.filter((word) => word.trim() === word && word !== '')).toHaveLength(100);
        expect(new Set(words).size).toBe(100);
      }
    }
  });
});

describe('drawMeaning', () => {
  it('draws one word per column, each with its own d100', () => {
    const rolls = [1, 100];
    const sides: number[] = [];
    const result = drawMeaning('actionTheme', 'en', (faces) => {
      sides.push(faces);
      return rolls.shift()!;
    });
    expect(sides).toEqual([100, 100]);
    const [actions, themes] = WORD_LISTS.en!.actionTheme;
    expect(result).toEqual({
      oracle: 'actionTheme',
      language: 'en',
      draws: [
        { roll: 1, word: actions![0] },
        { roll: 100, word: themes![99] }
      ]
    });
  });

  it('falls back to the reference language', () => {
    expect(drawMeaning('traitSubject', 'xx').language).toBe(REFERENCE_LOCALE);
  });
});
