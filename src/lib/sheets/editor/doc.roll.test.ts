import { describe, expect, it } from 'vitest';
import { parseVersion } from '../template/parse';
import type { Variable } from '../template/types';
import { version } from '../testing/template';
import {
  DEFAULT_ROLL,
  checkZoneRoll,
  linkVariable,
  newZone,
  patchVariable,
  removeVariable,
  rolledBy,
  setKind,
  setMax,
  setRoll,
  setStep,
  suits,
  type EditorDoc
} from './doc';

const rect = { x: 10, y: 10, width: 40, height: 20 };
const force: Variable = { id: 'v-str', name: 'force', label: 'Force', type: 'number' };
const nom: Variable = { id: 'v-name', name: 'nom', label: '', type: 'text' };

const base = (): EditorDoc => ({
  zones: [
    { ...newZone('r', 0, rect, 'roll'), roll: '1d20 + {force}', label: 'Attaque' },
    { ...newZone('g', 0, { ...rect, y: 40 }, 'gauge'), variable: 'v-str', step: 2, max: 'v-str' }
  ],
  variables: [force, nom]
});

describe('a roll zone', () => {
  it('is centred and rolls a d20 when drawn', () => {
    const zone = newZone('a', 0, rect, 'roll');
    expect(zone).toMatchObject({ kind: 'roll', align: 'center', roll: DEFAULT_ROLL });
    expect(zone.variable).toBeNull();
    expect('roll' in newZone('a', 0, rect, 'text')).toBe(false);
  });

  it('is a version that can be kept', () => {
    const doc = base();
    const kept = parseVersion(
      structuredClone({ ...version(), zones: [doc.zones[0]], variables: doc.variables })
    );
    expect(kept.zones[0]).toMatchObject({ kind: 'roll', roll: '1d20 + {force}' });
  });

  it('shows no variable: none suits it, and none is linked', () => {
    expect(suits(force, 'roll')).toBe(false);
    const doc = base();
    expect(linkVariable(doc, 'r', 'v-str')).toBe(doc);
  });
});

describe('what a roll zone rolls', () => {
  it('is set when it is dice, with the numbers it reads', () => {
    const doc = setRoll(base(), 'r', ' 2d6 + {force} ');
    expect(doc.zones[0]!.roll).toBe('2d6 + {force}');
  });

  it('is not changed by a notation that is wrong', () => {
    const doc = base();
    expect(setRoll(doc, 'r', '1d20 + {mana}')).toBe(doc);
    expect(setRoll(doc, 'r', '1d20 + {nom}')).toBe(doc);
    expect(setRoll(doc, 'r', 'banana')).toBe(doc);
    expect(checkZoneRoll(doc, '1d20 + {mana}')).toEqual({ code: 'unknownVariable', name: 'mana' });
    expect(checkZoneRoll(doc, '1d20')).toBeUndefined();
  });

  it('is left alone when it stays the same, and for a zone that rolls nothing', () => {
    const doc = base();
    expect(setRoll(doc, 'r', '1d20 + {force}')).toBe(doc);
    expect(setRoll(doc, 'g', '1d20')).toBe(doc);
  });
});

describe('changing the kind of a zone', () => {
  it('to a roll drops the variable and the settings, and gives a roll', () => {
    const rolled = setKind(base(), 'g', 'roll');
    expect(rolled.zones[1]).toMatchObject({ kind: 'roll', variable: null, roll: DEFAULT_ROLL });
    expect('step' in rolled.zones[1]!).toBe(false);
    expect('max' in rolled.zones[1]!).toBe(false);
  });

  it('from a roll drops the roll', () => {
    const doc = setKind(base(), 'r', 'text');
    expect(doc.zones[0]).toMatchObject({ kind: 'text', variable: null });
    expect('roll' in doc.zones[0]!).toBe(false);
  });

  it('keeps the roll when it is a roll already', () => {
    const doc = base();
    expect(setKind(doc, 'r', 'roll')).toBe(doc);
  });

  it('gives no step or maximum to a roll', () => {
    const doc = base();
    expect(setStep(doc, 'r', 3)).toBe(doc);
    expect(setMax(doc, 'r', 'v-str')).toBe(doc);
  });
});

describe('the variables a roll reads', () => {
  it('are named by the roll zones that read them', () => {
    expect(rolledBy(base(), 'v-str').map((zone) => zone.id)).toEqual(['r']);
    expect(rolledBy(base(), 'v-name')).toEqual([]);
    expect(rolledBy(base(), 'nobody')).toEqual([]);
  });

  it('cannot be removed', () => {
    const doc = base();
    expect(removeVariable(doc, 'v-str')).toBe(doc);
    expect(removeVariable(doc, 'v-name').variables).toEqual([force]);
  });

  it('are followed by the roll when renamed', () => {
    const doc = patchVariable(base(), 'v-str', { name: 'puissance' });
    expect(doc.zones[0]!.roll).toBe('1d20 + {puissance}');
    expect(doc.variables[0]!.name).toBe('puissance');
    expect(checkZoneRoll(doc, doc.zones[0]!.roll!)).toBeUndefined();
  });

  it('are renamed with the rolls of other zones left as they were', () => {
    const before = base();
    const doc = patchVariable(before, 'v-name', { name: 'nom_complet' });
    expect(doc.zones[0]!.roll).toBe('1d20 + {force}');
    expect(doc.variables[1]!.name).toBe('nom_complet');
  });
});
