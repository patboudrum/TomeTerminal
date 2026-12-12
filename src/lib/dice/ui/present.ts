/** What the screen says about a roll. Pure, hence testable. */
import type { MessageKey } from '$lib/i18n';
import type { DiceErrorCode } from '../errors';
import { formatDice } from '../format';
import type { DieResult, Term } from '../types';

export const errorKey = (code: DiceErrorCode): MessageKey => `dice.error.${code}`;

/** A Fudge die shows its sign; other dice show their number. */
export function face(term: Term, value: number): string {
  if (term.kind !== 'dice' || term.sides !== 'F' || value === 0) return String(value);
  return value > 0 ? `+${value}` : `−${-value}`;
}

export type Mark = 'dropped' | 'rerolled' | 'explosion' | 'success';

/** Everything to tell about one die, in the order of the legend. */
export function marks({ status, fromExplosion, success }: DieResult): Mark[] {
  return [
    ...(status === 'kept' ? [] : [status]),
    ...(fromExplosion ? (['explosion'] as const) : []),
    ...(success ? (['success'] as const) : [])
  ];
}

/** How long after it is made a roll still counts as new, window hops included. */
const FRESH_FOR = 1000;

/** Only a roll just made is animated: not one shown again. */
export const isFresh = (rolledAt: string, now: number): boolean =>
  now - Date.parse(rolledAt) < FRESH_FOR;

/** The notation of one term, without the operator joining it to the previous one. */
export const termNotation = (term: Term): string => formatDice({ terms: [{ ...term, sign: 1 }] });
