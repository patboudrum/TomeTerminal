import { matches } from './condition';
import { formatDice } from './format';
import { parseDice } from './parse';
import { createDie, type RollDie } from './random';
import {
  LIMITS,
  type DiceExpression,
  type DiceTerm,
  type DieResult,
  type RollResult,
  type Selection,
  type Term,
  type TermResult
} from './types';

type Die = { -readonly [K in keyof DieResult]: DieResult[K] };

/** Draws left to one roll; rerolls and explosions stop when none remain. */
interface Budget {
  left: number;
  truncated: boolean;
}

function canDrawMore(budget: Budget): boolean {
  if (budget.left > 0) return true;
  budget.truncated = true;
  return false;
}

/** Rolls the dice of one term, following rerolls and explosions, before any selection. */
function throwDice(term: DiceTerm, rollDie: RollDie, budget: Budget): Die[] {
  const { sides, reroll, explode } = term;
  const dice: Die[] = [];
  const draw = () => {
    budget.left -= 1;
    return sides === 'F' ? rollDie(3) - 2 : rollDie(sides);
  };
  const add = (value: number, status: Die['status'], fromExplosion: boolean) =>
    dice.push({ value, status, fromExplosion, success: false });

  for (let index = 0; index < term.count; index += 1) {
    let value = draw();
    let fromExplosion = false;
    for (;;) {
      if (reroll) {
        while (matches(reroll.condition, value) && canDrawMore(budget)) {
          add(value, 'rerolled', fromExplosion);
          value = draw();
          if (reroll.once) break;
        }
      }
      add(value, 'kept', fromExplosion);
      if (!explode || !matches(explode, value) || !canDrawMore(budget)) break;
      value = draw();
      fromExplosion = true;
    }
  }
  return dice;
}

function select(dice: Die[], { mode, end, count }: Selection): void {
  const live = dice.filter((die) => die.status === 'kept');
  // Stable sort: among equal values, the first one rolled is picked.
  const ranked = [...live].sort((a, b) =>
    end === 'highest' ? b.value - a.value : a.value - b.value
  );
  const picked = new Set(ranked.slice(0, count));
  for (const die of live) {
    if (picked.has(die) !== (mode === 'keep')) die.status = 'dropped';
  }
}

function rollTerm(term: Term, rollDie: RollDie, budget: Budget): TermResult {
  if (term.kind === 'constant') return { term, dice: [], subtotal: term.sign * term.value };

  if (term.kind === 'd66') {
    const dice: Die[] = [rollDie(6), rollDie(6)].map((value) => ({
      value,
      status: 'kept',
      fromExplosion: false,
      success: false
    }));
    budget.left -= 2;
    return { term, dice, subtotal: term.sign * (dice[0]!.value * 10 + dice[1]!.value) };
  }

  const dice = throwDice(term, rollDie, budget);
  if (term.selection) select(dice, term.selection);
  const { success } = term;
  let sum = 0;
  for (const die of dice) {
    if (die.status !== 'kept') continue;
    if (success) die.success = matches(success, die.value);
    sum += success ? Number(die.success) : die.value;
  }
  return { term, dice, subtotal: term.sign * sum };
}

/** Rolls a parsed expression. */
export function rollExpression(
  expression: DiceExpression,
  rollDie: RollDie = createDie()
): RollResult {
  const budget: Budget = { left: LIMITS.draws, truncated: false };
  const terms = expression.terms.map((term) => rollTerm(term, rollDie, budget));
  const pool = expression.terms.some((term) => term.kind === 'dice' && term.success);
  return {
    notation: formatDice(expression),
    mode: pool ? 'successes' : 'sum',
    terms,
    total: terms.reduce((total, result) => total + result.subtotal, 0),
    truncated: budget.truncated
  };
}

/** Parses and rolls; throws `DiceError` on a rejected notation. */
export function rollDice(notation: string, rollDie?: RollDie): RollResult {
  return rollExpression(parseDice(notation), rollDie);
}
