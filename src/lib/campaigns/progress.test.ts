import { describe, expect, it } from 'vitest';
import { clampValue, clockSegments, isProgressKind, isValidProgress } from './progress';
import { ELEMENT_KINDS } from './types';

describe('clocks and gauges', () => {
  it('are the only elements with a level', () => {
    expect(ELEMENT_KINDS.filter(isProgressKind)).toEqual(['clock', 'gauge']);
  });

  it('keeps a value within 0 and the size', () => {
    expect([-1, 0, 4, 9].map((value) => clampValue(value, 4))).toEqual([0, 0, 4, 4]);
  });

  it('accepts whole numbers within the sizes of the kind', () => {
    expect(isValidProgress('clock', 0, 2)).toBe(true);
    expect(isValidProgress('clock', 12, 12)).toBe(true);
    expect(isValidProgress('gauge', 999, 999)).toBe(true);
    for (const [value, size] of [
      [0, 1],
      [0, 13],
      [7, 6],
      [-1, 6],
      [1.5, 6],
      [0, null],
      [null, 6]
    ] as const) {
      expect(isValidProgress('clock', value, size), `${value}/${size}`).toBe(false);
    }
  });

  it('draws one segment per part, the first one from the top', () => {
    expect(clockSegments(4, 40)).toEqual([
      'M50 50L50.00 10.00A40 40 0 0 1 90.00 50.00Z',
      'M50 50L90.00 50.00A40 40 0 0 1 50.00 90.00Z',
      'M50 50L50.00 90.00A40 40 0 0 1 10.00 50.00Z',
      'M50 50L10.00 50.00A40 40 0 0 1 50.00 10.00Z'
    ]);
    expect(clockSegments(12, 40)).toHaveLength(12);
  });
});
