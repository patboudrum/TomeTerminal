/**
 * The roll of a zone (ADR-050): dice notation in which `{formula}` stands for a number of the
 * sheet, as in `1d20 + {mod_force}`. The braces hold the formulas of ADR-049, so that nothing
 * here can reach more than the numbers of the sheet. Pure.
 */
import type { DiceError, DiceErrorCode } from '$lib/dice/errors';
import { parseDice } from '$lib/dice/parse';
import type { FormulaVariable } from '../formula/compile';
import { evaluate } from '../formula/evaluate';
import {
  parseFormula,
  referencesOf,
  renameReference,
  type FormulaErrorCode,
  type Node
} from '../formula/parse';

export const ROLL_LIMITS = {
  /** Characters of the notation, braces included. */
  length: 200,
  /** Formulas in braces. */
  formulas: 10
} as const;

export type RollProblemCode =
  | FormulaErrorCode
  /** Braces with nothing in them. */
  | 'emptyBraces'
  /** An opening brace nothing closes. */
  | 'unclosedBrace'
  | 'tooMany'
  | 'unknownVariable'
  | 'notNumber'
  /** The dice notation, once the numbers are in, is not one. */
  | 'dice';

export interface RollProblem {
  readonly code: RollProblemCode;
  /** Index in the notation, when there is one; in the notation with its numbers in, for `dice`. */
  readonly at?: number;
  /** The name that is unknown, or not a number. */
  readonly name?: string;
  /** What is wrong with the dice, for `dice`. */
  readonly dice?: DiceErrorCode;
}

/** A piece of the notation: text kept as it is, or a formula to work out. */
export type RollPart = string | Node;

export type ParsedRoll =
  | { readonly ok: true; readonly parts: readonly RollPart[] }
  | { readonly ok: false; readonly problem: RollProblem };

interface Piece {
  readonly text: string;
  readonly formula: boolean;
  /** Index of the text in the source. */
  readonly at: number;
}

/** The source cut into text and the formulas in braces; `undefined` when a brace is not closed. */
function split(source: string): Piece[] | undefined {
  const pieces: Piece[] = [];
  let index = 0;
  while (index < source.length) {
    const open = source.indexOf('{', index);
    if (open < 0) {
      pieces.push({ text: source.slice(index), formula: false, at: index });
      break;
    }
    const close = source.indexOf('}', open + 1);
    if (close < 0) return undefined;
    if (open > index) pieces.push({ text: source.slice(index, open), formula: false, at: index });
    pieces.push({ text: source.slice(open + 1, close), formula: true, at: open + 1 });
    index = close + 1;
  }
  return pieces;
}

export function parseRoll(source: string): ParsedRoll {
  if (source.trim() === '') return { ok: false, problem: { code: 'empty' } };
  if (source.length > ROLL_LIMITS.length) {
    return { ok: false, problem: { code: 'tooLong', at: ROLL_LIMITS.length } };
  }
  const pieces = split(source);
  if (!pieces) {
    return { ok: false, problem: { code: 'unclosedBrace', at: source.lastIndexOf('{') } };
  }
  if (pieces.filter((piece) => piece.formula).length > ROLL_LIMITS.formulas) {
    return { ok: false, problem: { code: 'tooMany' } };
  }
  const parts: RollPart[] = [];
  for (const piece of pieces) {
    if (!piece.formula) {
      parts.push(piece.text);
      continue;
    }
    const parsed = parseFormula(piece.text);
    if (!parsed.ok) {
      const { code, at } = parsed.problem;
      return {
        ok: false,
        problem: { code: code === 'empty' ? 'emptyBraces' : code, at: piece.at + at }
      };
    }
    parts.push(parsed.ast);
  }
  return { ok: true, parts };
}

/** The names of the variables a notation reads, each once. */
export function referencesOfRoll(parts: readonly RollPart[]): string[] {
  const names = new Set<string>();
  for (const part of parts) {
    if (typeof part !== 'string') referencesOf(part).forEach((name) => names.add(name));
  }
  return [...names];
}

/**
 * The notation with every formula worked out, to the nearest whole number. A sign is folded
 * into the one before it (`+ -2` is `- 2`), so that a negative modifier reads as dice do.
 * `undefined` when a formula has no value.
 */
export function resolveRoll(
  parts: readonly RollPart[],
  lookup: (name: string) => number | undefined
): string | undefined {
  let out = '';
  for (const part of parts) {
    if (typeof part === 'string') {
      out += part;
      continue;
    }
    const value = evaluate(part, lookup);
    if (value === undefined) return undefined;
    const number = Math.round(value);
    const before = /\s*([+-])\s*$/.exec(out);
    if (before) {
      const minus = (before[1] === '-') !== number < 0;
      out = `${out.slice(0, before.index)} ${minus ? '-' : '+'} ${Math.abs(number)}`;
    } else {
      out += String(number);
    }
  }
  return out.trim();
}

/** What is wrong with a notation a zone would get, if anything. */
export function checkRoll(
  source: string,
  variables: readonly FormulaVariable[]
): RollProblem | undefined {
  const parsed = parseRoll(source);
  if (!parsed.ok) return parsed.problem;
  for (const name of referencesOfRoll(parsed.parts)) {
    const target = variables.find((variable) => variable.name === name);
    if (!target) return { code: 'unknownVariable', name };
    if (target.type === 'text') return { code: 'notNumber', name };
  }
  // The dice must read once the numbers are in; 1 stands for each of them. A formula that has
  // no value for 1 (a division by zero) is only known to have one on a sheet.
  const probe = resolveRoll(parsed.parts, () => 1);
  if (probe === undefined) return undefined;
  try {
    parseDice(probe);
  } catch (error) {
    // Only `DiceError` comes out of `parseDice`.
    const { code, position } = error as DiceError;
    return { code: 'dice', dice: code, at: position };
  }
  return undefined;
}

/** Whether the notation calls this variable. A notation that cannot be read calls none. */
export function readsVariable(source: string, name: string): boolean {
  const parsed = parseRoll(source);
  return parsed.ok && referencesOfRoll(parsed.parts).includes(name);
}

/** The notation with a variable called by another name, everything else left as written. */
export function renameInRoll(source: string, from: string, to: string): string {
  const pieces = split(source);
  if (!pieces) return source;
  return pieces
    .map((piece) => (piece.formula ? `{${renameReference(piece.text, from, to)}}` : piece.text))
    .join('');
}
