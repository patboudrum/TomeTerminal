import { describe, expect, it } from 'vitest';
import { version, zone } from '../testing/template';
import { TemplateError, type TemplateErrorCode } from './errors';
import { parseVersion } from './parse';
import type { Variable, Zone } from './types';

function codeOf(zones: Zone[], variables: Variable[]): TemplateErrorCode | undefined {
  try {
    parseVersion(structuredClone({ ...version(), zones, variables }));
  } catch (error) {
    if (error instanceof TemplateError) return error.code;
    throw error;
  }
  return undefined;
}

const force: Variable = { id: 'v-str', name: 'force', label: '', type: 'number' };
const nom: Variable = { id: 'v-name', name: 'nom', label: '', type: 'text' };
const rolling = (over: Partial<Zone> = {}) =>
  zone({ id: 'r', kind: 'roll', variable: null, roll: '1d20 + {force}', ...over });

describe('roll zones', () => {
  it('are kept as they are', () => {
    const parsed = parseVersion(
      structuredClone({ ...version(), zones: [rolling(), zone()], variables: [force, nom] })
    );
    expect(parsed.zones[0]).toEqual(rolling());
    expect('roll' in parsed.zones[1]!).toBe(false);
    expect(codeOf([rolling()], [force])).toBeUndefined();
    expect(codeOf([rolling({ roll: '2d6' })], [])).toBeUndefined();
  });

  it.each([
    ['no roll', undefined],
    ['a blank roll', '   '],
    ['a roll that is not text', 4],
    ['a roll that is too long', 'x'.repeat(201)]
  ])('refuse %s', (_, roll) => {
    const spoiled = { ...rolling(), roll } as unknown as Zone;
    if (roll === undefined) delete (spoiled as { roll?: string }).roll;
    expect(codeOf([spoiled], [force])).toBe('invalidField');
  });

  it('refuse a roll on a zone that is not a roll', () => {
    expect(codeOf([zone({ roll: '1d20' })], [nom])).toBe('invalidField');
  });

  it('refuse a variable', () => {
    expect(codeOf([rolling({ variable: 'v-str' })], [force])).toBe('mismatch');
  });

  it.each([
    ['dice that are not dice', 'banana'],
    ['a brace left open', '1d20 + {force'],
    ['a name that is no variable', '1d20 + {mana}'],
    ['a text', '1d20 + {nom}'],
    ['a formula that is wrong', '1d20 + {force +}']
  ])('refuse %s', (_, roll) => {
    expect(codeOf([rolling({ roll })], [force, nom])).toBe('invalidRoll');
  });
});
