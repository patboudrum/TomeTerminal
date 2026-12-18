import { describe, expect, it } from 'vitest';
import { MARGIN, MAX_ZOOM, MIN_ZOOM, nextZoom, scaleFor, ZOOM_STEPS } from './zoom';

const page = { width: 600, height: 800 };

describe('scaleFor', () => {
  it('keeps a chosen scale within the ladder', () => {
    expect(scaleFor(1.5, page, { width: 10, height: 10 })).toBe(1.5);
    expect(scaleFor(0.01, page, page)).toBe(MIN_ZOOM);
    expect(scaleFor(99, page, page)).toBe(MAX_ZOOM);
  });

  it('fits the width, leaving the margins', () => {
    expect(scaleFor('width', page, { width: 600 + 2 * MARGIN, height: 100 })).toBe(1);
  });

  it('fits the whole page by its tighter side', () => {
    // Wide space: the height decides.
    expect(scaleFor('page', page, { width: 2000, height: 400 + 2 * MARGIN })).toBe(0.5);
    // Narrow space: the width decides.
    expect(scaleFor('page', page, { width: 300 + 2 * MARGIN, height: 2000 })).toBe(0.5);
  });

  it('stays within the ladder and survives a space not measured yet', () => {
    expect(scaleFor('width', page, { width: 5000, height: 5000 })).toBe(MAX_ZOOM);
    expect(scaleFor('width', page, { width: 0, height: 0 })).toBe(MIN_ZOOM);
    expect(scaleFor('page', { width: 0, height: 0 }, { width: 500, height: 500 })).toBe(1);
  });
});

describe('nextZoom', () => {
  it('climbs and descends the ladder', () => {
    expect(nextZoom(1, 1)).toBe(1.25);
    expect(nextZoom(1, -1)).toBe(0.75);
  });

  it('enters it from between two steps', () => {
    expect(nextZoom(0.9, 1)).toBe(1);
    expect(nextZoom(0.9, -1)).toBe(0.75);
    // Within a hundredth of a step counts as that step.
    expect(nextZoom(1.004, 1)).toBe(1.25);
  });

  it('stays at either end', () => {
    expect(nextZoom(MAX_ZOOM, 1)).toBe(MAX_ZOOM);
    expect(nextZoom(MIN_ZOOM, -1)).toBe(MIN_ZOOM);
    expect(ZOOM_STEPS).toEqual([...ZOOM_STEPS].sort((a, b) => a - b));
  });
});
