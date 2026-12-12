/** The die of a range table: which notations are allowed, and every result they can give. */
import { formatDice, parseDice, type DiceExpression, type Term } from '$lib/dice';
import { TableError } from './errors';
import { TABLE_LIMITS } from './types';

export interface TableDie {
  /** Canonical notation. */
  readonly notation: string;
  /** Every possible result, in ascending order. */
  readonly values: readonly number[];
}

const D6 = [1, 2, 3, 4, 5, 6];
const D66 = D6.flatMap((tens) => D6.map((units) => tens * 10 + units));

/** Lowest and highest contribution of a term; refuses what would leave holes or have no end. */
function bounds(term: Exclude<Term, { kind: 'd66' }>): [number, number] {
  let low: number;
  let high: number;
  if (term.kind === 'constant') {
    low = high = term.value;
  } else {
    const { count, sides, selection, reroll, explode, success } = term;
    if (reroll || explode || success) throw new TableError('unsupportedDice');
    const kept = !selection
      ? count
      : selection.mode === 'keep'
        ? selection.count
        : count - selection.count;
    low = kept * (sides === 'F' ? -1 : 1);
    high = kept * (sides === 'F' ? 1 : sides);
  }
  return term.sign > 0 ? [low, high] : [-high, -low];
}

function valuesOf({ terms }: DiceExpression): readonly number[] {
  if (terms.some((term) => term.kind === 'd66')) {
    // Read as two digits, so nothing can be added to it.
    if (terms.length > 1 || terms[0]!.sign < 0) throw new TableError('unsupportedDice');
    return D66;
  }
  let low = 0;
  let high = 0;
  for (const term of terms as readonly Exclude<Term, { kind: 'd66' }>[]) {
    const [least, most] = bounds(term);
    low += least;
    high += most;
  }
  const size = high - low + 1;
  if (size > TABLE_LIMITS.values) throw new TableError('tooManyValues');
  return Array.from({ length: size }, (_, index) => low + index);
}

/** Reads the die of a range table; throws `TableError`. */
export function tableDie(notation: string): TableDie {
  let expression: DiceExpression;
  try {
    expression = parseDice(notation);
  } catch (cause) {
    throw new TableError('invalidDice', { field: 'dice', cause });
  }
  const values = valuesOf(expression);
  return { notation: formatDice(expression), values };
}
