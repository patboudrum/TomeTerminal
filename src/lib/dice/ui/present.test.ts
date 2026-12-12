import { describe, expect, it } from 'vitest';
import { CATALOGS, LOCALES } from '$lib/i18n/catalogs';
import { parseDice } from '../parse';
import { errorKey, face, marks, termNotation } from './present';

const term = (notation: string) => parseDice(notation).terms[0]!;

describe('presentation of a roll', () => {
  it('signs the faces of Fudge dice only', () => {
    expect([-1, 0, 1].map((value) => face(term('4dF'), value))).toEqual(['−1', '0', '+1']);
    expect(face(term('d6'), 1)).toBe('1');
  });

  it('lists what happened to a die', () => {
    const die = { value: 6, status: 'kept', fromExplosion: false, success: false } as const;
    expect(marks(die)).toEqual([]);
    expect(marks({ ...die, fromExplosion: true, success: true })).toEqual(['explosion', 'success']);
    expect(marks({ ...die, status: 'rerolled', fromExplosion: true })).toEqual([
      'rerolled',
      'explosion'
    ]);
  });

  it('writes a term without its operator', () => {
    expect(termNotation(parseDice('10-d6').terms[1]!)).toBe('1d6');
  });

  it.each(LOCALES)('has a message for a rejected notation in %s', (locale) => {
    expect(CATALOGS[locale]?.[errorKey('mixedPool')]).toBeTruthy();
  });
});
