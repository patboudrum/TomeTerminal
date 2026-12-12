/** What one consultation gives, ready to be shown and kept. */
import { createDie, type RollDie } from '$lib/dice';
import { drawMeaning } from './meaning';
import { QUESTION_LIMIT, type Likelihood, type MeaningOracle, type OracleEntry } from './types';
import { askOracle } from './yes-no';

/** The words that inspire a random event. */
const EVENT_ORACLE: MeaningOracle = 'actionTheme';

const newEntry = (question: string) => ({
  id: crypto.randomUUID(),
  askedAt: new Date().toISOString(),
  question: question.trim().slice(0, QUESTION_LIMIT)
});

/** A yes/no question; a random event comes with its words, so that nothing else is to ask. */
export function consult(
  question: string,
  likelihood: Likelihood,
  locale: string,
  rollDie: RollDie = createDie()
): OracleEntry {
  const answer = askOracle(likelihood, rollDie);
  const meaning = answer.event ? drawMeaning(EVENT_ORACLE, locale, rollDie) : undefined;
  return { ...newEntry(question), answer, ...(meaning && { meaning }) };
}

/** A pair of words asked for. */
export function inspire(
  question: string,
  oracle: MeaningOracle,
  locale: string,
  rollDie: RollDie = createDie()
): OracleEntry {
  return { ...newEntry(question), meaning: drawMeaning(oracle, locale, rollDie) };
}
