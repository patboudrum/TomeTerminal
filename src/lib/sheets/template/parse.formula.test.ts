import { describe, expect, it } from 'vitest';
import { version, zone } from '../testing/template';
import { TemplateError, type TemplateErrorCode } from './errors';
import { parseVersion } from './parse';
import { TEMPLATE_LIMITS, type Variable, type Zone } from './types';

function codeOf(zones: Zone[], variables: Variable[]): TemplateErrorCode | undefined {
  try {
    parseVersion(structuredClone({ ...version(), zones, variables }));
  } catch (error) {
    if (error instanceof TemplateError) return error.code;
    throw error;
  }
  return undefined;
}

const text = { id: 'v-name', name: 'nom', label: '', type: 'text' as const };
const level = { id: 'v-level', name: 'level', label: '', type: 'number' as const };
const hp = { id: 'v-hp', name: 'pv', label: '', type: 'number' as const };
const bonus = {
  id: 'v-bonus',
  name: 'bonus',
  label: '',
  type: 'number' as const,
  formula: 'level * 2'
};
const number = (over: Partial<Zone> = {}) =>
  zone({ id: 'n', kind: 'number', variable: 'v-hp', ...over });

describe('formulas', () => {
  it('keeps the formula of a variable, and a variable without one stays as it was', () => {
    const parsed = parseVersion(
      structuredClone({ ...version(), zones: [], variables: [level, bonus] })
    );
    expect(parsed.variables).toEqual([level, bonus]);
    expect('formula' in parsed.variables[0]!).toBe(false);
  });

  it.each([
    ['a formula that is not text', { ...bonus, formula: 4 }, 'invalidField'],
    ['an empty formula', { ...bonus, formula: ' ' }, 'invalidFormula'],
    ['a formula that cannot be read', { ...bonus, formula: 'level +' }, 'invalidFormula'],
    ['a formula of an unknown name', { ...bonus, formula: 'nobody' }, 'invalidFormula'],
    ['a formula on a text', { ...text, formula: '1' }, 'invalidFormula'],
    ['a formula that reads itself', { ...bonus, formula: 'bonus' }, 'invalidFormula']
  ] as const)('refuses %s', (_, variable, code) => {
    expect(codeOf([], [level, variable as unknown as Variable])).toBe(code);
  });

  it('refuses a formula that reads a text', () => {
    expect(codeOf([], [text, { ...bonus, formula: 'nom' }])).toBe('invalidFormula');
  });

  it('refuses formulas that read each other', () => {
    const a = { ...bonus, id: 'a', name: 'a', formula: 'b' };
    const b = { ...bonus, id: 'b', name: 'b', formula: 'a' };
    expect(codeOf([], [a, b])).toBe('invalidFormula');
  });

  it('shows a calculated variable in a number zone, and in no other', () => {
    expect(codeOf([number({ variable: 'v-bonus' })], [level, bonus])).toBeUndefined();
    expect(codeOf([number({ kind: 'counter', variable: 'v-bonus' })], [level, bonus])).toBe(
      'mismatch'
    );
    expect(codeOf([number({ kind: 'gauge', variable: 'v-bonus' })], [level, bonus])).toBe(
      'mismatch'
    );
    expect(
      codeOf([number({ kind: 'counter', variable: 'v-level' })], [level, bonus])
    ).toBeUndefined();
  });
});

describe('counters and gauges', () => {
  it('keeps their step and the maximum of a gauge, and nothing when there is none', () => {
    const gauge = number({ kind: 'gauge', step: 0.5, max: 'v-level' });
    const counter = number({ id: 'c', kind: 'counter', variable: 'v-level' });
    const parsed = parseVersion(
      structuredClone({ ...version(), zones: [gauge, counter], variables: [level, hp] })
    );
    expect(parsed.zones).toEqual([gauge, counter]);
    expect('step' in parsed.zones[1]!).toBe(false);
    expect('max' in parsed.zones[1]!).toBe(false);
  });

  it.each([
    ['a step on a plain number', { kind: 'number', step: 2 }],
    ['a step of 0', { kind: 'counter', step: 0 }],
    ['a negative step', { kind: 'counter', step: -1 }],
    ['a step that is not a number', { kind: 'counter', step: '1' }],
    ['a step that is not a number at all', { kind: 'counter', step: NaN }],
    ['a step that is too large', { kind: 'gauge', step: TEMPLATE_LIMITS.step + 1 }],
    ['a maximum on a counter', { kind: 'counter', max: 'v-level' }],
    ['a maximum that is not an id', { kind: 'gauge', max: 'a b' }],
    ['a maximum that is not text', { kind: 'gauge', max: 3 }]
  ])('refuses %s', (_, over) => {
    expect(codeOf([number(over as Partial<Zone>)], [level, hp])).toBe('invalidField');
  });

  it('refuses a maximum that is no variable, not a number, or the gauge itself', () => {
    const gauge = number({ kind: 'gauge' });
    expect(codeOf([{ ...gauge, max: 'v-gone' }], [level, hp])).toBe('unknownVariable');
    expect(codeOf([{ ...gauge, max: 'v-name' }], [text, hp])).toBe('mismatch');
    expect(codeOf([{ ...gauge, max: 'v-hp' }], [level, hp])).toBe('mismatch');
    expect(codeOf([{ ...gauge, max: 'v-level' }], [level, hp])).toBeUndefined();
    // A gauge with no variable yet may name its maximum.
    expect(codeOf([{ ...gauge, variable: null, max: 'v-hp' }], [hp])).toBeUndefined();
  });
});
