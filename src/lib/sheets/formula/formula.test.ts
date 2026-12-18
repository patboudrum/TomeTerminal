import { describe, expect, it } from 'vitest';
import {
  checkFormula,
  compile,
  computeValues,
  readersOf,
  renameInFormulas,
  type FormulaVariable
} from './compile';
import { evaluate } from './evaluate';
import { FORMULA_LIMITS, parseFormula, referencesOf, renameReference } from './parse';

/** The value of a formula with these numbers; `'error:code'` when it cannot be read. */
function run(source: string, numbers: Record<string, number> = {}): number | undefined | string {
  const parsed = parseFormula(source);
  if (!parsed.ok) return `error:${parsed.problem.code}`;
  return evaluate(parsed.ast, (name) => numbers[name]);
}

const problem = (source: string) => {
  const parsed = parseFormula(source);
  return parsed.ok ? undefined : parsed.problem;
};

describe('reading', () => {
  it('does arithmetic with the usual precedence', () => {
    expect(run('1 + 2 * 3')).toBe(7);
    expect(run('(1 + 2) * 3')).toBe(9);
    expect(run('10 - 4 - 3')).toBe(3);
    expect(run('7 / 2')).toBe(3.5);
    expect(run('7 % 4')).toBe(3);
    expect(run('2 * -3')).toBe(-6);
    expect(run('+4 - -4')).toBe(8);
    expect(run('.5 + 1.25')).toBe(1.75);
  });

  it('keeps the digits a float would lose', () => {
    expect(run('0.1 + 0.2')).toBe(0.3);
    expect(run('0.1 + 0.2 == 0.3')).toBe(1);
    expect(run('-0 * 1')).toBe(0);
    expect(Object.is(run('-0 * 1'), 0)).toBe(true);
  });

  it('compares, giving 1 or 0', () => {
    expect(run('1 < 2')).toBe(1);
    expect(run('2 <= 1')).toBe(0);
    expect(run('3 > 2')).toBe(1);
    expect(run('2 >= 3')).toBe(0);
    expect(run('2 == 2')).toBe(1);
    expect(run('2 != 2')).toBe(0);
    expect(run('1 + 1 == 2')).toBe(1);
  });

  it('calls the functions', () => {
    expect(run('floor((score - 10) / 2)', { score: 15 })).toBe(2);
    expect(run('floor((score - 10) / 2)', { score: 8 })).toBe(-1);
    expect(run('ceil(1.2)')).toBe(2);
    expect(run('trunc(-1.7)')).toBe(-1);
    expect(run('abs(-3)')).toBe(3);
    expect(run('round(2.5)')).toBe(3);
    expect(run('round(1.2345, 2)')).toBe(1.23);
    expect(run('round(1.5, 99)')).toBe(1.5);
    expect(run('round(1.5, -3)')).toBe(2);
    expect(run('min(3, 1, 2)')).toBe(1);
    expect(run('max(3, 1, 2)')).toBe(3);
    expect(run('clamp(15, 0, 10)')).toBe(10);
    expect(run('clamp(-5, 0, 10)')).toBe(0);
    expect(run('if(1, 5, 6)')).toBe(5);
    expect(run('if(0, 5, 6)')).toBe(6);
  });

  it('runs only the branch of if that is taken', () => {
    expect(run('if(d, 10 / d, 0)', { d: 0 })).toBe(0);
    expect(run('if(d, 10 / d, 0)', { d: 4 })).toBe(2.5);
    expect(run('if(missing, 1, 2)')).toBeUndefined();
  });

  it('has no value rather than a wrong one', () => {
    expect(run('1 / 0')).toBeUndefined();
    expect(run('1 % 0')).toBeUndefined();
    expect(run('1 / 0 + 1')).toBeUndefined();
    expect(run('9999999999 * 9999999999')).toBeUndefined();
    expect(run('-(9999999999 * 9999999999)')).toBeUndefined();
    expect(run('missing + 1')).toBeUndefined();
    expect(run('2 * missing')).toBeUndefined();
    expect(run('-missing')).toBeUndefined();
    expect(run('abs(missing)')).toBeUndefined();
  });

  it('says what is wrong and where', () => {
    expect(problem('')).toEqual({ code: 'empty', at: 0 });
    expect(problem('   ')).toEqual({ code: 'empty', at: 0 });
    expect(problem('x'.repeat(FORMULA_LIMITS.length + 1))?.code).toBe('tooLong');
    expect(problem('1 + $')).toEqual({ code: 'character', at: 4 });
    expect(problem('Score')).toEqual({ code: 'character', at: 0 });
    expect(problem('a = 1')).toEqual({ code: 'character', at: 2 });
    expect(problem('1 +')).toEqual({ code: 'unexpected', at: 3 });
    expect(problem('1 2')).toEqual({ code: 'unexpected', at: 2 });
    expect(problem('2d6')).toEqual({ code: 'unexpected', at: 1 });
    expect(problem('* 2')).toEqual({ code: 'unexpected', at: 0 });
    expect(problem('(1 + 2')).toEqual({ code: 'unclosed', at: 6 });
    expect(problem('(1 2)')).toEqual({ code: 'unexpected', at: 3 });
    expect(problem('1 + 2)')).toEqual({ code: 'unexpected', at: 5 });
    expect(problem('sqrt(4)')).toEqual({ code: 'unknownFunction', at: 0 });
    expect(problem('1 + floor(1, 2)')).toEqual({ code: 'arity', at: 4 });
    expect(problem('floor()')).toEqual({ code: 'arity', at: 0 });
    expect(problem('min(1,)')).toEqual({ code: 'unexpected', at: 6 });
    expect(problem('max(1')).toEqual({ code: 'unclosed', at: 5 });
    expect(problem('1e999999')?.code).toBe('unexpected');
    expect(problem('9'.repeat(400))).toEqual({ code: 'number', at: 0 });
    expect(problem('1000000000001')).toEqual({ code: 'number', at: 0 });
  });

  it('refuses what is too deep or too long to check', () => {
    expect(problem('('.repeat(FORMULA_LIMITS.depth + 1) + '1')?.code).toBe('tooComplex');
    expect(problem('-'.repeat(FORMULA_LIMITS.depth + 1) + '1')?.code).toBe('tooComplex');
    expect(problem('min(' + 'abs('.repeat(FORMULA_LIMITS.depth) + '1')?.code).toBe('tooComplex');
    expect(
      problem('('.repeat(FORMULA_LIMITS.depth) + '1' + ')'.repeat(FORMULA_LIMITS.depth))
    ).toBeUndefined();
    expect(
      problem(
        Array(FORMULA_LIMITS.nodes + 1)
          .fill('1')
          .join('+')
      )?.code
    ).toBe('tooComplex');
    expect(problem(Array(60).fill('1').join('+'))).toBeUndefined();
    // The last token is the one over the limit: the problem is at the end.
    expect(problem(Array(101).fill('1').join('+'))).toEqual({
      code: 'tooComplex',
      at: 201
    });
    expect(problem(Array(100).fill('1').join('+'))).toBeUndefined();
    expect(problem(`min(${Array(51).fill('1').join(',')})`)?.code).toBe('arity');
  });

  it('lists the variables it reads, once each', () => {
    const ast = parseFormula('floor(a / 2) + -b * a + min(c, 1)');
    expect(ast.ok && referencesOf(ast.ast)).toEqual(['a', 'b', 'c']);
    const none = parseFormula('2 + 2');
    expect(none.ok && referencesOf(none.ast)).toEqual([]);
  });

  it('renames a variable in a formula and leaves the rest as written', () => {
    expect(renameReference('floor( (str - 10)/2 ) + str', 'str', 'force')).toBe(
      'floor( (force - 10)/2 ) + force'
    );
    // A function is not a variable, whatever it is called.
    expect(renameReference('min(min, 3)', 'min', 'lowest')).toBe('min(lowest, 3)');
    expect(renameReference('strong + str2', 'str', 'force')).toBe('strong + str2');
    expect(renameReference('1 + $', 'str', 'force')).toBe('1 + $');
    expect(renameReference('1 + 2', 'str', 'force')).toBe('1 + 2');
  });
});

const variables: FormulaVariable[] = [
  { id: 'v-str', name: 'str', type: 'number' },
  { id: 'v-mod', name: 'str_mod', type: 'number', formula: 'floor((str - 10) / 2)' },
  { id: 'v-hp', name: 'hp_max', type: 'number', formula: '8 + str_mod * level + bonus' },
  { id: 'v-level', name: 'level', type: 'number' },
  { id: 'v-bonus', name: 'bonus', type: 'boolean' },
  { id: 'v-name', name: 'name', type: 'text' }
];

describe('checking the formulas of a version', () => {
  it('orders them after what they read', () => {
    const checked = compile(variables);
    expect(checked.ok && checked.compiled.order.map((one) => one.id)).toEqual(['v-mod', 'v-hp']);
    const reversed = compile([...variables].reverse());
    expect(reversed.ok && reversed.compiled.order.map((one) => one.id)).toEqual(['v-mod', 'v-hp']);
  });

  it('accepts a version with no formula', () => {
    expect(compile([{ id: 'a', name: 'a', type: 'text' }]).ok).toBe(true);
    expect(compile([]).ok).toBe(true);
  });

  it('names the first thing wrong', () => {
    const issue = (list: FormulaVariable[]) => {
      const checked = compile(list);
      return checked.ok ? undefined : checked.issue;
    };
    const a = { id: 'a', name: 'a', type: 'number' as const };
    expect(issue([{ ...a, type: 'text', formula: '1' }])).toEqual({ id: 'a', code: 'type' });
    expect(issue([{ ...a, formula: '1 +' }])).toEqual({ id: 'a', code: 'unexpected', at: 3 });
    expect(issue([{ ...a, formula: 'b + 1' }])).toEqual({
      id: 'a',
      code: 'unknownVariable',
      name: 'b'
    });
    expect(
      issue([
        { ...a, formula: 'n + 1' },
        { id: 'n', name: 'n', type: 'text' }
      ])
    ).toEqual({
      id: 'a',
      code: 'notNumber',
      name: 'n'
    });
    expect(issue([{ ...a, formula: 'a + 1' }])).toEqual({ id: 'a', code: 'cycle' });
    expect(
      issue([
        { ...a, formula: 'b' },
        { id: 'b', name: 'b', type: 'number', formula: 'c' },
        { id: 'c', name: 'c', type: 'number', formula: 'a' }
      ])?.code
    ).toBe('cycle');
  });

  it('reads a formula that two others share without calling it a cycle', () => {
    const shared = compile([
      { id: 'x', name: 'x', type: 'number' },
      { id: 'y', name: 'y', type: 'number', formula: 'x + 1' },
      { id: 'z', name: 'z', type: 'number', formula: 'y + y * x' }
    ]);
    expect(shared.ok && shared.compiled.order.map((one) => one.id)).toEqual(['y', 'z']);
  });

  it('checks a formula a variable would get', () => {
    expect(checkFormula(variables, 'v-str', 'level * 2')).toBeUndefined();
    expect(checkFormula(variables, 'v-str', 'str_mod')).toEqual({ id: 'v-str', code: 'cycle' });
    expect(checkFormula(variables, 'v-mod', 'hp_max')).toEqual({ id: 'v-mod', code: 'cycle' });
    expect(checkFormula(variables, 'v-mod', '1 +')?.code).toBe('unexpected');
  });

  it('finds who reads a variable', () => {
    expect(readersOf(variables, 'v-str').map((one) => one.id)).toEqual(['v-mod']);
    expect(readersOf(variables, 'v-mod').map((one) => one.id)).toEqual(['v-hp']);
    expect(readersOf(variables, 'v-name')).toEqual([]);
    expect(readersOf(variables, 'nobody')).toEqual([]);
    expect(readersOf([{ id: 'b', name: 'b', type: 'number', formula: '1 +' }], 'b')).toEqual([]);
  });

  it('renames in every formula', () => {
    const renamed = renameInFormulas(variables, 'str', 'force');
    expect(renamed.map((one) => one.formula)).toEqual([
      undefined,
      'floor((force - 10) / 2)',
      '8 + str_mod * level + bonus',
      undefined,
      undefined,
      undefined
    ]);
  });
});

describe('working the formulas out for a sheet', () => {
  const compiled = (() => {
    const checked = compile(variables);
    if (!checked.ok) throw new Error('not compiled');
    return checked.compiled;
  })();

  it('takes what was typed, and nothing as 0 and a tick as 1', () => {
    const none = computeValues(compiled, {});
    expect(none.get('v-mod')).toBe(-5);
    expect(none.get('v-hp')).toBe(8);
    const typed = computeValues(compiled, { 'v-str': 16, 'v-level': 3, 'v-bonus': true });
    expect(typed.get('v-mod')).toBe(3);
    expect(typed.get('v-hp')).toBe(18);
    expect(typed.has('v-str')).toBe(false);
  });

  it('ignores a value of the wrong type and one kept under a computed variable', () => {
    const result = computeValues(compiled, {
      'v-str': 'sixteen',
      'v-mod': 99,
      'v-level': true,
      'v-bonus': 'yes'
    });
    expect(result.get('v-mod')).toBe(-5);
    expect(result.get('v-hp')).toBe(8);
  });

  it('has no value for what cannot be worked out, and what depends on it', () => {
    const broken = compile([
      { id: 'd', name: 'd', type: 'number' },
      { id: 'r', name: 'r', type: 'number', formula: '10 / d' },
      { id: 's', name: 's', type: 'number', formula: 'r + 1' }
    ]);
    if (!broken.ok) throw new Error('not compiled');
    const result = computeValues(broken.compiled, {});
    expect(result.get('r')).toBeUndefined();
    expect(result.get('s')).toBeUndefined();
    expect(result.has('r')).toBe(true);
    expect(computeValues(broken.compiled, { d: 4 }).get('s')).toBe(3.5);
  });

  it('is not fooled by a variable named like a key of Object', () => {
    const odd = compile([
      { id: '__proto__', name: 'proto', type: 'number' },
      { id: 'r', name: 'r', type: 'number', formula: 'proto + 1' }
    ]);
    if (!odd.ok) throw new Error('not compiled');
    expect(computeValues(odd.compiled, {}).get('r')).toBe(1);
    expect(computeValues(odd.compiled, Object.fromEntries([['__proto__', 4]])).get('r')).toBe(5);
  });
});
