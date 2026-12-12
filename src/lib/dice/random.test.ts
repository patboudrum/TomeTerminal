import { describe, expect, it } from 'vitest';
import { createDie, type FillRandom } from './random';

/** A source that gives the listed 32-bit values, and counts the draws. */
function source(...values: number[]) {
  const state = { draws: 0 };
  const fill: FillRandom = (buffer) => {
    buffer[0] = values[state.draws]!;
    state.draws += 1;
  };
  return { fill, state };
}

describe('createDie', () => {
  it('maps a value to a face', () => {
    const die = createDie(source(0, 5, 6, 13).fill);
    expect([die(6), die(6), die(6), die(6)]).toEqual([1, 6, 1, 2]);
  });

  // 2^32 = 6 × 715827882 + 4: the last four values would favour the faces 1 to 4.
  it('draws again past the last whole multiple of the sides', () => {
    const { fill, state } = source(2 ** 32 - 1, 2 ** 32 - 4, 2 ** 32 - 5);
    expect(createDie(fill)(6)).toBe(6);
    expect(state.draws).toBe(3);
  });

  it('rejects nothing when the sides divide the range', () => {
    const { fill, state } = source(2 ** 32 - 1);
    expect(createDie(fill)(4)).toBe(4);
    expect(state.draws).toBe(1);
  });

  it('reaches every face, and no other, with the system source', () => {
    const die = createDie();
    const faces = new Set(Array.from({ length: 1000 }, () => die(6)));
    expect([...faces].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
