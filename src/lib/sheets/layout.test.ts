import { describe, expect, it } from 'vitest';
import {
  canvasSize,
  currentPage,
  layoutPages,
  MAX_CANVAS_PIXELS,
  pagesInView,
  scrollTopOf
} from './layout';
import { MARGIN } from './zoom';

const pages = [
  { width: 100, height: 200 },
  { width: 150, height: 100 },
  { width: 100, height: 200 }
];

describe('layoutPages', () => {
  it('stacks the pages with a margin around each', () => {
    const layout = layoutPages(pages, 2);
    expect(layout.sizes[1]).toEqual({ width: 300, height: 200 });
    expect(layout.tops).toEqual([
      MARGIN,
      MARGIN + 400 + MARGIN,
      MARGIN + 400 + MARGIN + 200 + MARGIN
    ]);
    expect(layout.height).toBe(layout.tops[2]! + 400 + MARGIN);
    expect(layout.width).toBe(300 + 2 * MARGIN);
  });

  it('is empty without pages', () => {
    expect(layoutPages([], 1)).toEqual({ tops: [], sizes: [], height: MARGIN, width: 2 * MARGIN });
  });
});

describe('what is in view', () => {
  const layout = layoutPages(pages, 1);
  // Pages at 16–216, 232–332, 348–548.

  it('finds the pages that touch the viewport', () => {
    expect(pagesInView(layout, 0, 100)).toEqual([0]);
    expect(pagesInView(layout, 200, 40)).toEqual([0, 1]);
    expect(pagesInView(layout, 300, 100)).toEqual([1, 2]);
  });

  it('widens the band to draw ahead of the scroll', () => {
    expect(pagesInView(layout, 0, 100, 200)).toEqual([0, 1]);
    expect(pagesInView(layout, 0, 100, 500)).toEqual([0, 1, 2]);
  });

  it('finds the page being read from the middle of the viewport', () => {
    expect(currentPage(layout, 0, 100)).toBe(0);
    expect(currentPage(layout, 250, 100)).toBe(1);
    expect(currentPage(layout, 1000, 100)).toBe(2);
    expect(currentPage(layoutPages([], 1), 0, 100)).toBe(0);
  });

  it('scrolls a page to the top, with its margin', () => {
    expect(scrollTopOf(layout, 0)).toBe(0);
    expect(scrollTopOf(layout, 2)).toBe(348 - MARGIN);
    expect(scrollTopOf(layout, 9)).toBe(0);
  });
});

describe('canvasSize', () => {
  it('follows the density of the screen, never below one pixel per pixel', () => {
    expect(canvasSize({ width: 100, height: 200 }, 2)).toEqual({ width: 200, height: 400 });
    expect(canvasSize({ width: 100, height: 200 }, 0.5)).toEqual({ width: 100, height: 200 });
    expect(canvasSize({ width: 0.2, height: 0.2 }, 1)).toEqual({ width: 1, height: 1 });
  });

  it('keeps a very large page within the cap, in proportion', () => {
    const size = canvasSize({ width: 6000, height: 8000 }, 2);
    expect(size.width * size.height).toBeLessThanOrEqual(MAX_CANVAS_PIXELS);
    expect(size.width / size.height).toBeCloseTo(0.75, 2);
  });
});
