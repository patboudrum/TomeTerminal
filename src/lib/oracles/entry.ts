/** What one consultation gives, ready to be shown and kept. */
import { createDie, type RollDie } from '$lib/dice';
import { pickFocus } from './focus';
import { drawMeaning } from './meaning';
import type { Generator, OraclePack } from './pack';
import {
  QUESTION_LIMIT,
  type Likelihood,
  type MeaningOracle,
  type OracleEntry,
  type SceneItem,
  type SceneKind
} from './types';
import { askOracle } from './yes-no';

/** The state of the scene that weighs on a question. */
export interface Scene {
  /** 0 when the counter is off. */
  readonly tension: number;
  readonly items: readonly SceneItem[];
}

const NO_SCENE: Scene = { tension: 0, items: [] };

/** The words that inspire a random event. */
const EVENT_ORACLE: MeaningOracle = 'actionTheme';

const newEntry = (question: string) => ({
  id: crypto.randomUUID(),
  askedAt: new Date().toISOString(),
  question: question.trim().slice(0, QUESTION_LIMIT)
});

/**
 * A yes/no question. A random event comes with its words, and with a thread or character it is
 * about, so that nothing else is to ask.
 */
export function consult(
  question: string,
  likelihood: Likelihood,
  locale: string,
  rollDie: RollDie = createDie(),
  { tension, items }: Scene = NO_SCENE
): OracleEntry {
  const answer = askOracle(likelihood, rollDie, tension);
  const entry = { ...newEntry(question), answer };
  if (!answer.event) return entry;
  const meaning = drawMeaning(EVENT_ORACLE, locale, rollDie);
  const focus = pickFocus(items, rollDie);
  return { ...entry, meaning, ...(focus && { focus }) };
}

/** A thread or a character asked for; none when its list has nothing active. */
export function drawFocus(
  question: string,
  kind: SceneKind,
  items: readonly SceneItem[],
  rollDie: RollDie = createDie()
): OracleEntry | undefined {
  const focus = pickFocus(items, rollDie, kind);
  return focus && { ...newEntry(question), focus };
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

/** One roll in each column of a generator. */
export function generate(
  question: string,
  pack: OraclePack,
  generator: Generator,
  rollDie: RollDie = createDie()
): OracleEntry {
  const parts = generator.columns.map(({ name, entries }) => {
    const roll = rollDie(entries.length);
    return { name, text: entries[roll - 1]!, roll, outOf: entries.length };
  });
  const { name: packName, language } = pack;
  return {
    ...newEntry(question),
    generated: { packName, name: generator.name, language, parts }
  };
}
