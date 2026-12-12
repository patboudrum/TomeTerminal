/** Draws the pairs of words of the meaning oracles. */
import { createDie, type RollDie } from '$lib/dice';
import { REFERENCE_LOCALE } from '$lib/i18n/catalogs';
import type { MeaningOracle, MeaningResult } from './types';

/** For each oracle, one list of 100 words per column. */
export type WordLists = Readonly<Record<MeaningOracle, readonly (readonly string[])[]>>;

// Adding a language = adding a JSON file named after its BCP 47 tag, as for the interface.
const files = import.meta.glob<WordLists>('./words/*.json', { eager: true, import: 'default' });

export const WORD_LISTS: Readonly<Record<string, WordLists>> = Object.fromEntries(
  Object.entries(files).map(([path, lists]) => [
    path.slice('./words/'.length, -'.json'.length),
    lists
  ])
);

export function drawMeaning(
  oracle: MeaningOracle,
  locale: string,
  rollDie: RollDie = createDie()
): MeaningResult {
  const language = Object.hasOwn(WORD_LISTS, locale) ? locale : REFERENCE_LOCALE;
  const draws = WORD_LISTS[language]![oracle].map((words) => {
    const roll = rollDie(words.length);
    return { roll, word: words[roll - 1]! };
  });
  return { oracle, language, draws };
}
