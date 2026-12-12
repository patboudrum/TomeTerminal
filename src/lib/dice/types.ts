/**
 * A parsed dice expression and the outcome of rolling it. Everything here is plain data, so it can
 * be stored in the history and sent between windows.
 */

/** Bounds that keep any notation, typed or imported, from freezing the application. */
export const LIMITS = {
  length: 200,
  terms: 20,
  /** Dice asked for by the whole expression. */
  dice: 1000,
  sides: 1000,
  constant: 1_000_000,
  /** Draws of one roll, rerolls and explosions included. */
  draws: 10_000
} as const;

export type Comparison = '=' | '>' | '>=' | '<' | '<=';

export interface Condition {
  readonly compare: Comparison;
  readonly value: number;
}

/** Which dice count: `4d6kh3` keeps the highest three, `4d6dl1` drops the lowest one. */
export interface Selection {
  readonly mode: 'keep' | 'drop';
  readonly end: 'highest' | 'lowest';
  readonly count: number;
}

export interface Reroll {
  readonly condition: Condition;
  /** Once, or until the value no longer matches. */
  readonly once: boolean;
}

/** `'F'`: Fudge / Fate die, whose faces are -1, 0 and +1. */
export type Sides = number | 'F';

export type Sign = 1 | -1;

export interface DiceTerm {
  readonly kind: 'dice';
  readonly sign: Sign;
  readonly count: number;
  readonly sides: Sides;
  readonly reroll?: Reroll;
  /** A die matching this adds one more die. */
  readonly explode?: Condition;
  readonly selection?: Selection;
  /** When present, the term counts matching dice instead of adding values. */
  readonly success?: Condition;
}

/** Two six-sided dice read as tens and units (11 to 66). */
export interface D66Term {
  readonly kind: 'd66';
  readonly sign: Sign;
}

export interface ConstantTerm {
  readonly kind: 'constant';
  readonly sign: Sign;
  readonly value: number;
}

export type Term = DiceTerm | D66Term | ConstantTerm;

export interface DiceExpression {
  readonly terms: readonly Term[];
}

export interface DieResult {
  readonly value: number;
  /** `rerolled`: replaced by the next die; `dropped`: left out by a selection. */
  readonly status: 'kept' | 'dropped' | 'rerolled';
  /** Added because the previous die exploded. */
  readonly fromExplosion: boolean;
  readonly success: boolean;
}

export interface TermResult {
  readonly term: Term;
  /** In the order rolled; empty for a constant. */
  readonly dice: readonly DieResult[];
  /** Signed contribution to the total. */
  readonly subtotal: number;
}

export interface RollResult {
  /** Canonical notation of what was rolled. */
  readonly notation: string;
  /** What `total` is: a sum, or a number of successes (dice pool). */
  readonly mode: 'sum' | 'successes';
  readonly terms: readonly TermResult[];
  readonly total: number;
  /** A reroll or an explosion was cut short by `LIMITS.draws`. */
  readonly truncated: boolean;
}
