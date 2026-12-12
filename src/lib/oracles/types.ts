/**
 * The yes/no oracle and what it answers. Everything here is plain data: a result will be kept in
 * a history and sent between windows. The interface translates the ids.
 */

/** From the least to the most likely. */
export const LIKELIHOODS = [
  'almostImpossible',
  'veryUnlikely',
  'unlikely',
  'even',
  'likely',
  'veryLikely',
  'almostCertain'
] as const;

export type Likelihood = (typeof LIKELIHOODS)[number];

/** In the order they take on the die, from 1 to 100. */
export const ANSWERS = ['yesAnd', 'yes', 'yesBut', 'noBut', 'no', 'noAnd'] as const;

export type Answer = (typeof ANSWERS)[number];

/** The results of the d100 that give one answer, both ends included. */
export interface AnswerBand {
  readonly answer: Answer;
  readonly from: number;
  readonly to: number;
}

export interface OracleResult {
  readonly likelihood: Likelihood;
  /** Percent chance of a yes, whatever its nuance, when the question was asked. */
  readonly chance: number;
  /** The d100, from 1 to 100. */
  readonly roll: number;
  readonly answer: Answer;
  /** A double was rolled: something unexpected happens too. */
  readonly event: boolean;
}
