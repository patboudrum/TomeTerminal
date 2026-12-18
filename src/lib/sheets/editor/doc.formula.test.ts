import { describe, expect, it } from 'vitest';
import { parseVersion } from '../template/parse';
import type { Variable } from '../template/types';
import { version } from '../testing/template';
import {
  addVariable,
  calculatedVariable,
  linkVariable,
  newZone,
  patchVariable,
  readBy,
  removeVariable,
  setFormula,
  setKind,
  setMax,
  setStep,
  suits,
  type EditorDoc
} from './doc';

const rect = { x: 10, y: 10, width: 40, height: 20 };
const strength: Variable = { id: 'v-str', name: 'force', label: 'Force', type: 'number' };
const modifier: Variable = {
  id: 'v-mod',
  name: 'mod_force',
  label: 'Mod.',
  type: 'number',
  formula: 'floor((force - 10) / 2)'
};
const hp: Variable = { id: 'v-hp', name: 'pv', label: 'PV', type: 'number' };
const name: Variable = { id: 'v-name', name: 'nom', label: '', type: 'text' };

const base = (): EditorDoc => ({
  zones: [
    { ...newZone('g', 0, rect, 'gauge'), variable: 'v-hp', max: 'v-str' },
    { ...newZone('n', 0, { ...rect, y: 40 }, 'number'), variable: 'v-mod' },
    { ...newZone('t', 0, { ...rect, y: 70 }, 'text'), variable: 'v-name' }
  ],
  variables: [strength, modifier, hp, name]
});

describe('counters and gauges', () => {
  it('are centred when drawn', () => {
    expect(newZone('a', 0, rect, 'counter').align).toBe('center');
    expect(newZone('a', 0, rect, 'gauge').align).toBe('center');
    expect(newZone('a', 0, rect, 'number').align).toBe('left');
  });

  it('suit a number that is typed, not one worked out', () => {
    expect(suits(hp, 'gauge')).toBe(true);
    expect(suits(hp, 'counter')).toBe(true);
    expect(suits(modifier, 'number')).toBe(true);
    expect(suits(modifier, 'counter')).toBe(false);
    expect(suits(modifier, 'gauge')).toBe(false);
    expect(suits(name, 'gauge')).toBe(false);
  });

  it('lose their settings when the zone changes kind, and keep them otherwise', () => {
    const doc = setStep(base(), 'g', 5);
    const counter = setKind(doc, 'g', 'counter');
    expect(counter.zones[0]).toMatchObject({ kind: 'counter', variable: 'v-hp', step: 5 });
    expect('max' in counter.zones[0]!).toBe(false);
    const number = setKind(doc, 'g', 'number');
    expect('step' in number.zones[0]!).toBe(false);
    expect('max' in number.zones[0]!).toBe(false);
    expect(number.zones[0]!.variable).toBe('v-hp');
    // The same kind again changes nothing.
    expect(setKind(doc, 'g', 'gauge')).toBe(doc);
  });

  it('let go of a variable worked out when the zone becomes one of them', () => {
    expect(setKind(base(), 'n', 'gauge').zones[1]!.variable).toBeNull();
    expect(setKind(base(), 'n', 'text').zones[1]!.variable).toBeNull();
    expect(setKind(base(), 'g', 'counter').zones[0]!.variable).toBe('v-hp');
    expect(setKind(base(), 'g', 'checkbox').zones[0]!.variable).toBeNull();
  });

  it('set the step, and go back to 1', () => {
    const doc = setStep(base(), 'g', 0.5);
    expect(doc.zones[0]!.step).toBe(0.5);
    expect('step' in setStep(doc, 'g', null).zones[0]!).toBe(false);
    // Only a counter or a gauge has one.
    expect(setStep(base(), 't', 2)).toEqual(base());
    const same = base();
    expect(setStep(same, 't', 2)).toBe(same);
    expect(setStep(same, 'nobody', 2)).toBe(same);
  });

  it('set the maximum of a gauge: a number, not its own', () => {
    const doc = base();
    expect(setMax(doc, 'g', 'v-mod').zones[0]!.max).toBe('v-mod');
    expect(setMax(doc, 'g', 'v-hp')).toBe(doc);
    expect(setMax(doc, 'g', 'v-name')).toBe(doc);
    expect(setMax(doc, 'g', 'v-gone')).toBe(doc);
    expect(setMax(doc, 'n', 'v-str')).toBe(doc);
    expect('max' in setMax(doc, 'g', null).zones[0]!).toBe(false);
  });

  it('drop their maximum when the gauge is linked to the variable that holds it', () => {
    const doc = base();
    const next = linkVariable(doc, 'g', 'v-str');
    expect(next.zones[0]!.variable).toBe('v-str');
    expect('max' in next.zones[0]!).toBe(false);
    expect(linkVariable(doc, 'g', 'v-mod').zones[0]!.max).toBe('v-str');
    expect(linkVariable(doc, 'g', null).zones[0]!.max).toBe('v-str');
    expect(linkVariable(doc, 'nobody', 'v-hp')).toBe(doc);
  });
});

describe('formulas', () => {
  it('makes a variable worked out, with a name of its own', () => {
    const doc = base();
    const made = calculatedVariable(doc, 'c1', 'Calcul', 'calcul');
    expect(made).toEqual({
      id: 'c1',
      name: 'calcul',
      label: 'Calcul',
      type: 'number',
      formula: '0'
    });
    const again = calculatedVariable(addVariable(doc, made), 'c2', 'Calcul', 'calcul');
    expect(again.name).toBe('calcul_2');
    expect(addVariable(doc, made).variables).toHaveLength(5);
    // A label that gives no name falls back on the base.
    expect(calculatedVariable(doc, 'c3', '???', 'calcul').name).toBe('calcul');
  });

  it('gives a number a formula, and types it again', () => {
    const doc = base();
    const next = setFormula(doc, 'v-hp', 'force * 2');
    expect(next.variables[2]).toEqual({ ...hp, formula: 'force * 2' });
    expect(next.zones[0]!.variable).toBeNull();
    const back = setFormula(next, 'v-hp', null);
    expect(back.variables[2]).toEqual(hp);
    expect('formula' in back.variables[2]!).toBe(false);
  });

  it('keeps the zones that can show a worked-out number', () => {
    const doc = base();
    const next = setFormula(doc, 'v-str', 'pv + 1');
    expect(next.variables[0]!.formula).toBe('pv + 1');
    // The number zone stays; the gauge, linked to hp, is not touched.
    expect(next.zones[1]).toBe(doc.zones[1]);
    const linked = linkVariable(doc, 'n', 'v-hp');
    expect(setFormula(linked, 'v-hp', 'force').zones[1]!.variable).toBe('v-hp');
  });

  it('refuses a formula that is wrong, one on a text, and one that changes nothing', () => {
    const doc = base();
    expect(setFormula(doc, 'v-hp', 'force +')).toBe(doc);
    expect(setFormula(doc, 'v-hp', 'pv')).toBe(doc);
    expect(setFormula(doc, 'v-str', 'mod_force')).toBe(doc);
    expect(setFormula(doc, 'v-name', '1')).toBe(doc);
    expect(setFormula(doc, 'nobody', '1')).toBe(doc);
    expect(setFormula(doc, 'v-mod', 'floor((force - 10) / 2)')).toBe(doc);
    expect(setFormula(doc, 'v-hp', null)).toBe(doc);
  });

  it('follows a renamed variable into the formulas that read it', () => {
    const next = patchVariable(base(), 'v-str', { name: 'strength' });
    expect(next.variables[0]!.name).toBe('strength');
    expect(next.variables[1]!.formula).toBe('floor((strength - 10) / 2)');
    // A label changes nothing in a formula, nor does the name a variable already has.
    expect(patchVariable(base(), 'v-str', { label: 'F' }).variables[1]).toEqual(modifier);
    expect(patchVariable(base(), 'v-str', { name: 'force' }).variables[1]!.formula).toBe(
      'floor((force - 10) / 2)'
    );
    expect(patchVariable(base(), 'nobody', { name: 'x' }).variables).toEqual(base().variables);
  });

  it('refuses a rename the formulas could not follow', () => {
    const long: Variable = {
      id: 'v-long',
      name: 'calcul',
      label: '',
      type: 'number',
      formula: Array(80).fill('a').join('+')
    };
    const doc: EditorDoc = {
      zones: [],
      variables: [{ id: 'v-a', name: 'a', label: '', type: 'number' }, long]
    };
    expect(patchVariable(doc, 'v-a', { name: 'a'.repeat(10) })).toBe(doc);
    expect(patchVariable(doc, 'v-a', { name: 'b' }).variables[1]!.formula).toBe(
      Array(80).fill('b').join('+')
    );
  });

  it('keeps a variable a formula reads, and lets go of the others and their maximum', () => {
    const doc = base();
    expect(readBy(doc, 'v-str').map((variable) => variable.id)).toEqual(['v-mod']);
    expect(removeVariable(doc, 'v-str')).toBe(doc);
    expect(readBy(doc, 'v-mod')).toEqual([]);
    const gone = removeVariable(doc, 'v-mod');
    expect(gone.variables.map((variable) => variable.id)).toEqual(['v-str', 'v-hp', 'v-name']);
    expect(gone.zones[1]!.variable).toBeNull();
    // The gauge held by a variable that goes is no longer held.
    const free = removeVariable(setFormula(doc, 'v-mod', null), 'v-str');
    expect('max' in free.zones[0]!).toBe(false);
    expect(free.zones[0]!.variable).toBe('v-hp');
  });

  it('makes a document the template validation accepts', () => {
    let doc = setStep(base(), 'g', 2);
    doc = setFormula(doc, 'v-mod', 'floor((force - 10) / 2) + 1');
    doc = addVariable(doc, calculatedVariable(doc, 'c1', 'Calcul', 'calcul'));
    const parsed = parseVersion({ ...version(), ...doc });
    expect(parsed.variables.at(-1)!.formula).toBe('0');
  });
});
