import { describe, expect, it } from 'vitest';
import { fitScale, nextZoom } from './zoom';

describe('media zoom', () => {
  it('fits a large picture in the space without enlarging a small one', () => {
    const space = { width: 800, height: 600 };
    expect(fitScale({ width: 1600, height: 600 }, space)).toBe(0.5);
    expect(fitScale({ width: 800, height: 2400 }, space)).toBe(0.25);
    expect(fitScale({ width: 32, height: 32 }, space)).toBe(1);
    // Not loaded yet.
    expect(fitScale({ width: 0, height: 0 }, space)).toBe(1);
  });

  it('steps along the ladder from any scale, and stops at its ends', () => {
    expect(nextZoom(0.37, 1)).toBe(0.5);
    expect(nextZoom(0.37, -1)).toBe(0.25);
    expect(nextZoom(1, 1)).toBe(1.5);
    expect(nextZoom(0.999, 1)).toBe(1.5);
    expect(nextZoom(4, 1)).toBe(4);
    expect(nextZoom(0.1, -1)).toBe(0.1);
    // A huge map may fit below the ladder.
    expect(nextZoom(0.04, -1)).toBe(0.04);
    expect(nextZoom(0.04, 1)).toBe(0.1);
  });
});
