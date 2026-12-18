import { describe, expect, it } from 'vitest';
import { SHEET_LIMITS } from './types';
import { cleanValue, parseNumber, parseValues, valueOf, withValue } from './values';

const text = { id: 't', type: 'text' as const };
const number = { id: 'n', type: 'number' as const };
const box = { id: 'b', type: 'boolean' as const };

describe('cleanValue', () => {
  it('keeps a text, and nothing for an empty one or for what is not a text', () => {
    expect(cleanValue(text, 'Élodie')).toBe('Élodie');
    expect(cleanValue(text, ' ')).toBe(' ');
    expect(cleanValue(text, '')).toBeUndefined();
    expect(cleanValue(text, 3)).toBeUndefined();
    expect(cleanValue(text, 'x'.repeat(SHEET_LIMITS.text))).toHaveLength(SHEET_LIMITS.text);
    expect(cleanValue(text, 'x'.repeat(SHEET_LIMITS.text + 1))).toBeUndefined();
  });

  it('keeps a number that is one, zero and negatives included', () => {
    expect(cleanValue(number, 0)).toBe(0);
    expect(cleanValue(number, -3.5)).toBe(-3.5);
    expect(cleanValue(number, SHEET_LIMITS.number)).toBe(SHEET_LIMITS.number);
    expect(cleanValue(number, SHEET_LIMITS.number * 10)).toBeUndefined();
    expect(cleanValue(number, NaN)).toBeUndefined();
    expect(cleanValue(number, Infinity)).toBeUndefined();
    expect(cleanValue(number, '3')).toBeUndefined();
  });

  it('keeps a tick, and nothing for a box left empty', () => {
    expect(cleanValue(box, true)).toBe(true);
    expect(cleanValue(box, false)).toBeUndefined();
    expect(cleanValue(box, 'true')).toBeUndefined();
  });
});

describe('parseNumber', () => {
  it.each([
    ['12', 12],
    ['-3', -3],
    ['+4', 4],
    ['−7', -7],
    ['1,5', 1.5],
    ['1.5', 1.5],
    ['.5', 0.5],
    ['3.', 3],
    ['1 234', 1234],
    ['1\u00a0234,5', 1234.5],
    ['1\u202f234', 1234]
  ])('reads %j as %d', (typed, expected) => {
    expect(parseNumber(typed)).toBe(expected);
  });

  it('says nothing was typed, or that what was typed is not a number', () => {
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('  ')).toBeNull();
    for (const typed of ['abc', '1,2,3', '--1', '1e5', '-', '.', '1 2a', '0x10']) {
      expect(parseNumber(typed), typed).toBeUndefined();
    }
    expect(parseNumber('9'.repeat(30))).toBeUndefined();
  });
});

describe('withValue', () => {
  it('adds, changes and removes a value, without touching the original', () => {
    const start = { a: 'one' };
    const added = withValue(start, 'b', 2);
    expect(added).toEqual({ a: 'one', b: 2 });
    expect(withValue(added, 'a', 'uno')).toEqual({ a: 'uno', b: 2 });
    expect(withValue(added, 'a', undefined)).toEqual({ b: 2 });
    expect(start).toEqual({ a: 'one' });
  });

  it('is the very same object when nothing changes', () => {
    const start = { a: 'one' };
    expect(withValue(start, 'a', 'one')).toBe(start);
    expect(withValue(start, 'b', undefined)).toBe(start);
  });

  it('treats `__proto__` as a name like another', () => {
    const made = withValue({}, '__proto__', 'x');
    expect(Object.keys(made)).toEqual(['__proto__']);
    expect(Object.getPrototypeOf(made)).toBe(Object.prototype);
    expect(withValue(made, '__proto__', undefined)).toEqual({});
  });
});

describe('valueOf', () => {
  it('reads the value of a variable of the right type only', () => {
    const values = { t: 'Élodie', n: 12, b: true };
    expect(valueOf(values, text)).toBe('Élodie');
    expect(valueOf(values, number)).toBe(12);
    expect(valueOf(values, box)).toBe(true);
    expect(valueOf(values, { id: 't', type: 'number' })).toBeUndefined();
    expect(valueOf(values, { id: 'none', type: 'text' })).toBeUndefined();
    expect(valueOf({}, { id: 'toString', type: 'text' })).toBeUndefined();
  });
});

describe('parseValues', () => {
  it('keeps texts, numbers and ticks', () => {
    expect(parseValues({ a: 'x', b: 0, c: -1.5, d: true })).toEqual({
      a: 'x',
      b: 0,
      c: -1.5,
      d: true
    });
  });

  it('drops what is not worth keeping, and what is not an object', () => {
    expect(
      parseValues({
        empty: '',
        no: false,
        nan: null,
        list: [1],
        object: {},
        big: SHEET_LIMITS.number * 2,
        long: 'x'.repeat(SHEET_LIMITS.text + 1),
        ['']: 'nameless',
        ['k'.repeat(SHEET_LIMITS.key + 1)]: 'long name',
        ok: 'yes'
      })
    ).toEqual({ ok: 'yes' });
    for (const raw of [null, undefined, 'text', 4, true, [1, 2]]) {
      expect(parseValues(raw)).toEqual({});
    }
  });

  it('keeps no more values than a sheet may have', () => {
    const many = Object.fromEntries(
      Array.from({ length: SHEET_LIMITS.values + 5 }, (_, index) => [`v${index}`, index])
    );
    expect(Object.keys(parseValues(many))).toHaveLength(SHEET_LIMITS.values);
  });

  it('keeps a `__proto__` key as data', () => {
    const parsed = parseValues(JSON.parse('{"__proto__": "x"}'));
    expect(Object.keys(parsed)).toEqual(['__proto__']);
    expect(Object.getPrototypeOf(parsed)).toBe(Object.prototype);
  });
});
