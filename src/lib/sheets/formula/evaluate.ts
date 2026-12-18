/** Running a formula: numbers in, a number out, and nothing else can happen. */
import { FORMULA_LIMITS, type Node } from './parse';

/** The number a name stands for, or `undefined` when it has none. */
export type Lookup = (name: string) => number | undefined;

/** Digits kept after the point: `0.1 + 0.2` is `0.3`. */
const PRECISION = 1e9;

/** The number, tidied; `undefined` when it is too large to be kept. */
function keep(value: number): number | undefined {
  if (!Number.isFinite(value) || Math.abs(value) > FORMULA_LIMITS.number) return undefined;
  // `+ 0` turns a negative zero into zero.
  return Math.round(value * PRECISION) / PRECISION + 0;
}

/**
 * The value of a tree. `undefined` when it has none: a division by zero, a result too large, a
 * name with no number. That spreads to everything that depends on it, and is never an exception.
 */
export function evaluate(node: Node, lookup: Lookup): number | undefined {
  switch (node.type) {
    case 'number':
      return node.value;
    case 'variable':
      return lookup(node.name);
    case 'negate': {
      const value = evaluate(node.operand, lookup);
      return value === undefined ? undefined : keep(-value);
    }
    case 'binary': {
      const left = evaluate(node.left, lookup);
      const right = evaluate(node.right, lookup);
      return left === undefined || right === undefined ? undefined : apply(node.op, left, right);
    }
    case 'call':
      return call(node.fn, node.args, lookup);
  }
}

function apply(op: string, left: number, right: number): number | undefined {
  switch (op) {
    case '+':
      return keep(left + right);
    case '-':
      return keep(left - right);
    case '*':
      return keep(left * right);
    case '/':
      return right === 0 ? undefined : keep(left / right);
    case '%':
      return right === 0 ? undefined : keep(left % right);
    case '<':
      return Number(left < right);
    case '<=':
      return Number(left <= right);
    case '>':
      return Number(left > right);
    case '>=':
      return Number(left >= right);
    case '==':
      return Number(left === right);
    default:
      return Number(left !== right);
  }
}

function call(fn: string, args: readonly Node[], lookup: Lookup): number | undefined {
  // Only the branch taken is run: `if(d, a / d, 0)` does not divide by zero.
  if (fn === 'if') {
    const condition = evaluate(args[0]!, lookup);
    if (condition === undefined) return undefined;
    return evaluate(args[condition !== 0 ? 1 : 2]!, lookup);
  }
  const values: number[] = [];
  for (const arg of args) {
    const value = evaluate(arg, lookup);
    if (value === undefined) return undefined;
    values.push(value);
  }
  const [first = 0, second = 0, third = 0] = values;
  switch (fn) {
    case 'abs':
      return Math.abs(first);
    case 'ceil':
      return Math.ceil(first);
    case 'floor':
      return Math.floor(first);
    case 'trunc':
      return Math.trunc(first);
    case 'round': {
      // To the nearest, halves upwards; the second argument is a number of digits after the point.
      const scale = 10 ** Math.min(9, Math.max(0, Math.trunc(second)));
      return keep(Math.round(first * scale) / scale);
    }
    case 'min':
      return Math.min(...values);
    case 'max':
      return Math.max(...values);
    default:
      // clamp
      return Math.min(Math.max(first, second), third);
  }
}
