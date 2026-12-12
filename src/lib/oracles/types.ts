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

/** The pairs of words an oracle can suggest, to be read freely. */
export const MEANING_ORACLES = ['actionTheme', 'traitSubject'] as const;

export type MeaningOracle = (typeof MEANING_ORACLES)[number];

/** One word per column of the oracle, each drawn with a d100. */
export interface MeaningResult {
  readonly oracle: MeaningOracle;
  /** Language of the words, which are kept as they were drawn. */
  readonly language: string;
  readonly draws: readonly { readonly roll: number; readonly word: string }[];
}

export const QUESTION_LIMIT = 500;

/** One consultation: a yes/no answer, a pair of words, or an answer whose event has words. */
export interface OracleEntry {
  readonly id: string;
  /** ISO 8601. */
  readonly askedAt: string;
  /** May be empty. */
  readonly question: string;
  readonly answer?: OracleResult;
  /** The words asked for, or those that inspire the event of the answer. */
  readonly meaning?: MeaningResult;
}
