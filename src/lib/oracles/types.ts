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
  /** Something unexpected happens too. */
  readonly event: boolean;
  /** When the tension counter was on: its level, and the d20 that decided the event. */
  readonly tension?: { readonly level: number; readonly roll: number };
}

export const TENSION_MAX = 5;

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

/** What the player follows from scene to scene. */
export const SCENE_KINDS = ['thread', 'character'] as const;

export type SceneKind = (typeof SCENE_KINDS)[number];

export interface SceneItem {
  readonly id: string;
  readonly kind: SceneKind;
  readonly name: string;
  /** False for a resolved thread or a character who left: kept, but no longer drawn. */
  readonly active: boolean;
  /** ISO 8601. */
  readonly createdAt: string;
}

/** One item drawn among the active ones of its list, with its own copy of the name. */
export interface OracleFocus {
  readonly kind: SceneKind;
  readonly name: string;
  /** A number from 1 to `outOf`. */
  readonly roll: number;
  readonly outOf: number;
}

/** What a generator of a pack gave, with its own copy of the texts. */
export interface Generated {
  readonly packName: string;
  /** Name of the generator. */
  readonly name: string;
  readonly language: string;
  /** One per column: its name, what was drawn, and the die. */
  readonly parts: readonly {
    readonly name: string;
    readonly text: string;
    readonly roll: number;
    readonly outOf: number;
  }[];
}

export const QUESTION_LIMIT = 500;

/** One consultation: an answer (with what its event brought), words, a draw or a generation. */
export interface OracleEntry {
  readonly id: string;
  /** ISO 8601. */
  readonly askedAt: string;
  /** May be empty. */
  readonly question: string;
  readonly answer?: OracleResult;
  /** The words asked for, or those that inspire the event of the answer. */
  readonly meaning?: MeaningResult;
  /** The thread or character asked for, or the one an event is about. */
  readonly focus?: OracleFocus;
  readonly generated?: Generated;
}
