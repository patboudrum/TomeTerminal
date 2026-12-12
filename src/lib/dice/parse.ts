import { matches } from './condition';
import { DiceError } from './errors';
import {
  LIMITS,
  type Comparison,
  type Condition,
  type DiceExpression,
  type DiceTerm,
  type Selection,
  type Sides,
  type Sign,
  type Term
} from './types';

// Sticky patterns: each one is matched exactly where the cursor stands.
const SIGN = /[+-]/y;
const NUMBER = /\d+/y;
const DIE = /d/iy;
const SPECIAL_SIDES = /[%f]/iy;
const ADVANTAGE = /adv|dis/iy;
const SELECTION = /k[hl]?|d[hl]/iy;
const EXPLODE = /!/y;
const REROLL = /ro?/iy;
const COMPARISON = /[<>]=?|=/y;

function createCursor(input: string) {
  let index = 0;
  const skipSpaces = () => {
    while (/\s/.test(input.charAt(index))) index += 1;
  };
  return {
    /** Index of the next character that is not a space. */
    position(): number {
      skipSpaces();
      return index;
    },
    /** True when only spaces remain. */
    atEnd(): boolean {
      skipSpaces();
      return index === input.length;
    },
    /** Consumes the pattern if it comes next; returns it in lower case. */
    eat(pattern: RegExp): string | undefined {
      skipSpaces();
      pattern.lastIndex = index;
      const found = pattern.exec(input)?.[0];
      if (found === undefined) return undefined;
      index = pattern.lastIndex;
      return found.toLowerCase();
    }
  };
}

type Cursor = ReturnType<typeof createCursor>;

function readNumber(cursor: Cursor): number | undefined {
  const digits = cursor.eat(NUMBER);
  return digits === undefined ? undefined : Number(digits);
}

function requireNumber(cursor: Cursor): number {
  const value = readNumber(cursor);
  if (value === undefined) throw new DiceError('missingNumber', cursor.position());
  return value;
}

/** `>=8`, `3` (same as `=3`), or nothing. */
function readCondition(cursor: Cursor): Condition | undefined {
  const compare = cursor.eat(COMPARISON) as Comparison | undefined;
  if (compare) return { compare, value: requireNumber(cursor) };
  const value = readNumber(cursor);
  return value === undefined ? undefined : { compare: '=', value };
}

type Modifiers = {
  -readonly [K in 'reroll' | 'explode' | 'selection' | 'success']?: DiceTerm[K];
} & { advantage?: boolean };

function readModifiers(cursor: Cursor, sides: Sides): Modifiers {
  const found: Modifiers = {};
  const set = <K extends keyof Modifiers>(key: K, value: Modifiers[K], at: number) => {
    if (found[key] !== undefined) throw new DiceError('duplicateModifier', at);
    found[key] = value;
  };
  for (;;) {
    const at = cursor.position();
    // Fudge dice only take a selection; their faces are not numbers to compare with.
    const numbered = (): number => {
      if (sides === 'F') throw new DiceError('unsupportedModifier', at);
      return sides;
    };
    let token: string | undefined;
    if ((token = cursor.eat(ADVANTAGE))) {
      const end = token === 'adv' ? 'highest' : 'lowest';
      set('selection', { mode: 'keep', end, count: 1 }, at);
      found.advantage = true;
    } else if ((token = cursor.eat(SELECTION))) {
      const mode: Selection['mode'] = token.startsWith('k') ? 'keep' : 'drop';
      const end: Selection['end'] = token.endsWith('l') ? 'lowest' : 'highest';
      set('selection', { mode, end, count: readNumber(cursor) ?? 1 }, at);
    } else if (cursor.eat(EXPLODE)) {
      const value = numbered();
      set('explode', readCondition(cursor) ?? { compare: '=', value }, at);
    } else if ((token = cursor.eat(REROLL))) {
      numbered();
      const condition = readCondition(cursor) ?? { compare: '=', value: 1 };
      set('reroll', { condition, once: token === 'ro' }, at);
    } else {
      const compare = cursor.eat(COMPARISON) as Comparison | undefined;
      if (!compare) return found;
      numbered();
      set('success', { compare, value: requireNumber(cursor) }, at);
    }
  }
}

/** Refuses conditions that no face matches, and those that would never stop. */
function checkConditions(sides: number, { reroll, explode, success }: Modifiers, at: number) {
  const faces = Array.from({ length: sides }, (_, index) => index + 1);
  for (const condition of [reroll?.condition, explode, success]) {
    if (condition && !faces.some((face) => matches(condition, face))) {
      throw new DiceError('conditionNeverMatches', at);
    }
  }
  const stable =
    reroll && !reroll.once ? faces.filter((face) => !matches(reroll.condition, face)) : faces;
  if (stable.length === 0 || (explode && stable.every((face) => matches(explode, face)))) {
    throw new DiceError('conditionAlwaysMatches', at);
  }
}

function readDice(cursor: Cursor, sign: Sign, count: number | undefined, at: number): Term {
  const special = cursor.eat(SPECIAL_SIDES);
  const sides: Sides = special === 'f' ? 'F' : special === '%' ? 100 : requireNumber(cursor);

  if (sides === 66) {
    if (count !== undefined && count !== 1) throw new DiceError('tooManyDice', at);
    if (Object.keys(readModifiers(cursor, sides)).length > 0) {
      throw new DiceError('unsupportedModifier', at);
    }
    return { kind: 'd66', sign };
  }
  if (sides !== 'F' && (sides < 2 || sides > LIMITS.sides)) {
    throw new DiceError('invalidSides', at);
  }

  const modifiers = readModifiers(cursor, sides);
  const { advantage, ...rest } = modifiers;
  let dice = count ?? 1;
  if (advantage) {
    // `d20adv` is shorthand for `2d20kh1`.
    if (dice !== 1) throw new DiceError('advantageCount', at);
    dice = 2;
  }
  if (dice < 1 || dice > LIMITS.dice) throw new DiceError('tooManyDice', at);

  const { selection } = rest;
  if (selection) {
    const most = selection.mode === 'keep' ? dice : dice - 1;
    if (selection.count < 1 || selection.count > most) {
      throw new DiceError('invalidSelection', at);
    }
  }
  if (sides !== 'F') checkConditions(sides, rest, at);
  return { kind: 'dice', sign, count: dice, sides, ...rest };
}

function readTerm(cursor: Cursor, sign: Sign): Term {
  const at = cursor.position();
  const value = readNumber(cursor);
  if (cursor.eat(DIE)) return readDice(cursor, sign, value, at);
  if (value === undefined) throw new DiceError(cursor.atEnd() ? 'incomplete' : 'unexpected', at);
  if (value > LIMITS.constant) throw new DiceError('numberTooLarge', at);
  return { kind: 'constant', sign, value };
}

function diceAsked(term: Term): number {
  return term.kind === 'dice' ? term.count : term.kind === 'd66' ? 2 : 0;
}

/** Parses a notation such as `4d6kh3+2`; throws `DiceError`. */
export function parseDice(input: string): DiceExpression {
  if (input.length > LIMITS.length) throw new DiceError('tooLong', LIMITS.length);
  if (input.trim() === '') throw new DiceError('empty', 0);

  const cursor = createCursor(input);
  const terms: Term[] = [];
  let dice = 0;
  let pool: boolean | undefined;
  let sign: Sign = cursor.eat(SIGN) === '-' ? -1 : 1;
  for (;;) {
    const at = cursor.position();
    const term = readTerm(cursor, sign);
    terms.push(term);
    if (terms.length > LIMITS.terms) throw new DiceError('tooManyTerms', at);
    dice += diceAsked(term);
    if (dice > LIMITS.dice) throw new DiceError('tooManyDice', at);
    // Constants may join a pool (automatic successes); summed dice may not.
    if (term.kind !== 'constant') {
      const counts = term.kind === 'dice' && term.success !== undefined;
      if (pool !== undefined && pool !== counts) throw new DiceError('mixedPool', at);
      pool = counts;
    }

    if (cursor.atEnd()) break;
    const operator = cursor.eat(SIGN);
    if (!operator) throw new DiceError('unexpected', cursor.position());
    sign = operator === '-' ? -1 : 1;
  }
  if (pool === undefined) throw new DiceError('noDice', 0);
  return { terms };
}
