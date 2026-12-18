/**
 * The formulas of a version, checked together and ready to run: every name is a variable that
 * has a number, no formula depends on itself, and there is an order to work them out in.
 */
import { evaluate } from './evaluate';
import {
  parseFormula,
  referencesOf,
  renameReference,
  type FormulaErrorCode,
  type Node
} from './parse';

/** What the formulas need to know of a variable (a template's `Variable` is one). */
export interface FormulaVariable {
  readonly id: string;
  readonly name: string;
  readonly type: 'text' | 'number' | 'boolean';
  /** Present on a variable worked out by a formula, absent on one that is typed. */
  readonly formula?: string;
}

export type ProblemCode =
  | FormulaErrorCode
  /** A formula on a variable that is not a number. */
  | 'type'
  /** A name that is no variable. */
  | 'unknownVariable'
  /** A name of a variable that holds text. */
  | 'notNumber'
  | 'cycle';

export interface FormulaIssue {
  /** The variable whose formula is wrong. */
  readonly id: string;
  readonly code: ProblemCode;
  /** Index in the formula, for the errors of reading. */
  readonly at?: number;
  /** The name that is unknown, or not a number. */
  readonly name?: string;
}

export interface Compiled {
  /** The formulas, each after the ones it reads. */
  readonly order: readonly { readonly id: string; readonly ast: Node }[];
  readonly byName: ReadonlyMap<string, FormulaVariable>;
}

export type Checked =
  | { readonly ok: true; readonly compiled: Compiled }
  | { readonly ok: false; readonly issue: FormulaIssue };

const fail = (issue: FormulaIssue): Checked => ({ ok: false, issue });

/** Checks the formulas of a version; the first thing wrong is reported. */
export function compile(variables: readonly FormulaVariable[]): Checked {
  const byName = new Map(variables.map((variable) => [variable.name, variable]));
  const asts = new Map<string, Node>();

  for (const variable of variables) {
    if (variable.formula === undefined) continue;
    if (variable.type !== 'number') return fail({ id: variable.id, code: 'type' });
    const parsed = parseFormula(variable.formula);
    if (!parsed.ok) {
      return fail({ id: variable.id, code: parsed.problem.code, at: parsed.problem.at });
    }
    const names = referencesOf(parsed.ast);
    for (const name of names) {
      const target = byName.get(name);
      if (!target) return fail({ id: variable.id, code: 'unknownVariable', name });
      if (target.type === 'text') return fail({ id: variable.id, code: 'notNumber', name });
    }
    asts.set(variable.id, parsed.ast);
  }

  // Depth first: a formula comes once everything it reads has.
  const order: { id: string; ast: Node }[] = [];
  const state = new Map<string, 'working' | 'done'>();
  const visit = (id: string): boolean => {
    if (state.get(id) === 'done') return true;
    if (state.get(id) === 'working') return false;
    state.set(id, 'working');
    for (const name of referencesOf(asts.get(id)!)) {
      const target = byName.get(name)!;
      if (asts.has(target.id) && !visit(target.id)) return false;
    }
    state.set(id, 'done');
    order.push({ id, ast: asts.get(id)! });
    return true;
  };
  for (const id of asts.keys()) {
    if (!visit(id)) return fail({ id, code: 'cycle' });
  }
  return { ok: true, compiled: { order, byName } };
}

/** What is wrong with a formula a variable would get, if anything; the others stay as they are. */
export function checkFormula(
  variables: readonly FormulaVariable[],
  id: string,
  formula: string
): FormulaIssue | undefined {
  const checked = compile(
    variables.map((variable) => (variable.id === id ? { ...variable, formula } : variable))
  );
  return checked.ok ? undefined : checked.issue;
}

/** The variables whose formulas read this one. */
export function readersOf<T extends FormulaVariable>(variables: readonly T[], id: string): T[] {
  const name = variables.find((variable) => variable.id === id)?.name;
  return variables.filter((variable) => {
    if (variable.formula === undefined || name === undefined) return false;
    const parsed = parseFormula(variable.formula);
    return parsed.ok && referencesOf(parsed.ast).includes(name);
  });
}

/** The variables with the formulas that call `from` calling `to` instead. */
export function renameInFormulas<T extends FormulaVariable>(
  variables: readonly T[],
  from: string,
  to: string
): T[] {
  return variables.map((variable) =>
    variable.formula === undefined
      ? variable
      : { ...variable, formula: renameReference(variable.formula, from, to) }
  );
}

/**
 * The number each name stands for in a sheet: what was typed (nothing is 0, a ticked box is 1)
 * or what a formula gave, `undefined` when it has no value.
 */
export function computeValues(
  compiled: Compiled,
  values: Readonly<Record<string, string | number | boolean>>
): ReadonlyMap<string, number | undefined> {
  const results = new Map<string, number | undefined>();
  const lookup = (name: string): number | undefined => {
    const variable = compiled.byName.get(name)!;
    if (results.has(variable.id)) return results.get(variable.id);
    const raw = Object.hasOwn(values, variable.id) ? values[variable.id] : undefined;
    if (variable.type === 'boolean') return raw === true ? 1 : 0;
    return typeof raw === 'number' ? raw : 0;
  };
  for (const { id, ast } of compiled.order) results.set(id, evaluate(ast, lookup));
  return results;
}
