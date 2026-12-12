export type DiceErrorCode =
  | 'empty'
  | 'tooLong'
  | 'unexpected'
  | 'incomplete'
  | 'missingNumber'
  | 'noDice'
  | 'tooManyTerms'
  | 'tooManyDice'
  | 'invalidSides'
  | 'numberTooLarge'
  | 'duplicateModifier'
  | 'unsupportedModifier'
  | 'invalidSelection'
  | 'advantageCount'
  | 'conditionNeverMatches'
  | 'conditionAlwaysMatches'
  | 'mixedPool';

/** A rejected notation. The interface translates `code`; `position` is an index in the input. */
export class DiceError extends Error {
  constructor(
    readonly code: DiceErrorCode,
    readonly position: number
  ) {
    super(`Invalid dice notation: ${code} at ${position}`);
    this.name = 'DiceError';
  }
}
