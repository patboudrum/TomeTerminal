import { describe, expect, it } from 'vitest';
import type { SheetValues } from '../play/types';
import { TEMPLATE_FORMAT, type TemplateVersion, type Variable } from '../template/types';
import { isUnchanged, losesValues, planUpgrade, shortValue, undoValues } from './plan';

const variable = (id: string, over: Partial<Variable> = {}): Variable => ({
  id,
  name: id,
  label: id.toUpperCase(),
  type: 'text',
  ...over
});

const version = (number: number, variables: Variable[]): TemplateVersion => ({
  format: TEMPLATE_FORMAT,
  number,
  createdAt: '2026-12-19T00:00:00.000Z',
  note: '',
  pdf: { file: 'f', hash: 'h', size: 1, name: 'sheet.pdf', pages: [{ width: 100, height: 100 }] },
  zones: [],
  variables
});

const name = variable('name');
const hp = variable('hp', { type: 'number' });
const brave = variable('brave', { type: 'boolean' });
const values: SheetValues = { name: 'Élodie', hp: 12, brave: true };

describe('planUpgrade', () => {
  it('carries every value when the variables are the same', () => {
    const plan = planUpgrade(values, version(1, [name, hp, brave]), version(2, [name, hp, brave]));
    expect(plan).toMatchObject({ from: 1, to: 2, values, carried: ['name', 'hp', 'brave'] });
    expect(isUnchanged(plan)).toBe(true);
    expect(losesValues(plan)).toBe(false);
  });

  it('keeps the value of a renamed variable and says so', () => {
    const renamed = { ...hp, name: 'pv', label: 'Points de vie' };
    const plan = planUpgrade(
      { name: 'Élodie', hp: 12 },
      version(1, [name, hp]),
      version(2, [name, renamed])
    );
    expect(plan.values).toEqual({ name: 'Élodie', hp: 12 });
    expect(plan.renamed).toEqual([{ before: hp, after: renamed }]);
    expect(isUnchanged(plan)).toBe(false);
    expect(losesValues(plan)).toBe(false);
  });

  it('reports a change of label alone as a rename, and a change of nothing as none', () => {
    const relabeled = { ...name, label: 'Nom' };
    expect(planUpgrade(values, version(1, [name]), version(2, [relabeled])).renamed).toHaveLength(
      1
    );
    expect(planUpgrade(values, version(1, [name]), version(2, [{ ...name }])).renamed).toEqual([]);
  });

  it('lists the added variables, which hold nothing', () => {
    const plan = planUpgrade({ name: 'Élodie' }, version(1, [name]), version(2, [name, hp]));
    expect(plan.added).toEqual([hp]);
    expect(plan.values).toEqual({ name: 'Élodie' });
    expect(losesValues(plan)).toBe(false);
  });

  it('drops the value of a removed variable and says what it held', () => {
    const plan = planUpgrade(values, version(1, [name, hp, brave]), version(2, [name]));
    expect(plan.values).toEqual({ name: 'Élodie' });
    expect(plan.removed).toEqual([
      { variable: hp, value: 12 },
      { variable: brave, value: true }
    ]);
    expect(plan.dropped).toEqual([]);
    expect(losesValues(plan)).toBe(true);
  });

  it('lists a removed variable that held nothing without calling it a loss', () => {
    const plan = planUpgrade({ name: 'Élodie' }, version(1, [name, hp]), version(2, [name]));
    expect(plan.removed).toEqual([{ variable: hp }]);
    expect(losesValues(plan)).toBe(false);
    expect(isUnchanged(plan)).toBe(false);
  });

  it('drops a value that no longer fits the type of its variable', () => {
    const asNumber = { ...name, type: 'number' as const };
    const plan = planUpgrade({ name: 'Élodie' }, version(1, [name]), version(2, [asNumber]));
    expect(plan.values).toEqual({});
    expect(plan.dropped).toEqual([
      { id: 'name', variable: name, value: 'Élodie', reason: 'retyped' }
    ]);
    expect(losesValues(plan)).toBe(true);
  });

  it('drops the value of a variable that is now worked out', () => {
    const worked = { ...hp, formula: '1 + 1' };
    const plan = planUpgrade({ hp: 12 }, version(1, [hp]), version(2, [worked]));
    expect(plan.values).toEqual({});
    expect(plan.dropped).toEqual([{ id: 'hp', variable: hp, value: 12, reason: 'calculated' }]);
  });

  it('describes a stored value of a variable that is new and calculated from the new one', () => {
    const worked = { ...hp, formula: '1 + 1' };
    const plan = planUpgrade({ hp: 3 }, version(1, [name]), version(2, [name, worked]));
    expect(plan.dropped).toEqual([{ id: 'hp', variable: worked, value: 3, reason: 'calculated' }]);
  });

  it('drops a key that no version has, once', () => {
    const plan = planUpgrade({ ghost: 'boo' }, version(1, [name]), version(2, [name]));
    expect(plan.dropped).toEqual([{ id: 'ghost', value: 'boo', reason: 'unknown' }]);
    expect(plan.removed).toEqual([]);
  });

  it('describes a key the old version never had but the new one has, from the new variable', () => {
    const plan = planUpgrade({ hp: 'x' }, version(1, [name]), version(2, [name, hp]));
    expect(plan.dropped).toEqual([{ id: 'hp', variable: hp, value: 'x', reason: 'retyped' }]);
  });

  it('keeps a key such as __proto__ as data', () => {
    const odd = variable('__proto__');
    const plan = planUpgrade(
      JSON.parse('{"__proto__": "x"}') as SheetValues,
      version(1, [odd]),
      version(2, [odd])
    );
    expect(Object.keys(plan.values)).toEqual(['__proto__']);
    expect(Object.getPrototypeOf(plan.values)).toBe(Object.prototype);
  });
});

describe('undoValues', () => {
  it('brings back what was left behind and keeps what was typed since', () => {
    const before: SheetValues = { name: 'Élodie', hp: 12, brave: true };
    const current: SheetValues = { name: 'Brann' };
    expect(undoValues(before, current, ['name'])).toEqual({ name: 'Brann', hp: 12, brave: true });
  });

  it('does not bring back a carried value that was cleared since', () => {
    expect(undoValues({ name: 'Élodie', hp: 12 }, {}, ['name'])).toEqual({ hp: 12 });
  });
});

describe('shortValue', () => {
  it('shows a tick, a number, and a text on one line, cut short', () => {
    expect(shortValue(true)).toBe('✓');
    expect(shortValue(-3.5)).toBe('-3.5');
    expect(shortValue('  a\n  b ')).toBe('a b');
    expect(shortValue('x'.repeat(50))).toBe(`${'x'.repeat(39)}…`);
    expect(shortValue('abcdef', 6)).toBe('abcdef');
  });
});
