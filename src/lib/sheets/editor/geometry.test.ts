import { describe, expect, it } from 'vitest';
import {
  HANDLES,
  MIN_SIZE,
  boundsOf,
  clampRect,
  drawnRect,
  moveRect,
  resizeRect,
  round,
  roundRect
} from './geometry';

const page = { width: 200, height: 100 };
const rect = { x: 50, y: 40, width: 60, height: 20 };

describe('rounding', () => {
  it('keeps a hundredth of a point', () => {
    expect(round(1.23456)).toBe(1.23);
    expect(roundRect({ x: 0.004, y: 1.006, width: 2.5, height: 3 })).toEqual({
      x: 0,
      y: 1.01,
      width: 2.5,
      height: 3
    });
  });
});

describe('clampRect', () => {
  it('leaves a rectangle on the page as it is', () => {
    expect(clampRect(rect, page)).toEqual(rect);
  });

  it('brings it back onto the page, whichever side it left by', () => {
    expect(clampRect({ ...rect, x: -10, y: -5 }, page)).toMatchObject({ x: 0, y: 0 });
    expect(clampRect({ ...rect, x: 190, y: 95 }, page)).toMatchObject({ x: 140, y: 80 });
  });

  it('cuts down what is larger than the page, or than a grip', () => {
    expect(clampRect({ x: 0, y: 0, width: 500, height: 500 }, page)).toEqual({
      x: 0,
      y: 0,
      width: 200,
      height: 100
    });
    expect(clampRect({ x: 0, y: 0, width: 1, height: 0 }, page)).toMatchObject({
      width: MIN_SIZE,
      height: MIN_SIZE
    });
  });
});

describe('moveRect', () => {
  it('moves, and stops at the edges', () => {
    expect(moveRect(rect, 5, -5, page)).toEqual({ ...rect, x: 55, y: 35 });
    expect(moveRect(rect, 1000, 1000, page)).toMatchObject({ x: 140, y: 80 });
    expect(moveRect(rect, -1000, -1000, page)).toMatchObject({ x: 0, y: 0 });
  });
});

describe('resizeRect', () => {
  it.each([
    ['e', { x: 50, y: 40, width: 70, height: 20 }],
    ['w', { x: 60, y: 40, width: 50, height: 20 }],
    ['s', { x: 50, y: 40, width: 60, height: 30 }],
    ['n', { x: 50, y: 50, width: 60, height: 10 }],
    ['se', { x: 50, y: 40, width: 70, height: 30 }],
    ['nw', { x: 60, y: 50, width: 50, height: 10 }],
    ['ne', { x: 50, y: 50, width: 70, height: 10 }],
    ['sw', { x: 60, y: 40, width: 50, height: 30 }]
  ] as const)('moves only the sides the %s handle holds', (handle, expected) => {
    expect(resizeRect(rect, handle, 10, 10, page)).toEqual(expected);
  });

  it('never goes past the page', () => {
    expect(resizeRect(rect, 'se', 1000, 1000, page)).toEqual({
      x: 50,
      y: 40,
      width: 150,
      height: 60
    });
    expect(resizeRect(rect, 'nw', -1000, -1000, page)).toEqual({
      x: 0,
      y: 0,
      width: 110,
      height: 60
    });
  });

  it('never goes below a grip, nor turns inside out', () => {
    expect(resizeRect(rect, 'e', -1000, 0, page)).toMatchObject({ x: 50, width: MIN_SIZE });
    expect(resizeRect(rect, 'w', 1000, 0, page)).toMatchObject({ x: 104, width: MIN_SIZE });
    expect(resizeRect(rect, 's', 0, -1000, page)).toMatchObject({ y: 40, height: MIN_SIZE });
    expect(resizeRect(rect, 'n', 0, 1000, page)).toMatchObject({ y: 54, height: MIN_SIZE });
  });

  it('has a handle for each corner and side', () => {
    expect(new Set(HANDLES).size).toBe(8);
  });
});

describe('drawnRect', () => {
  it('is the same whichever way the pointer went', () => {
    const expected = { x: 10, y: 20, width: 30, height: 40 };
    expect(drawnRect({ x: 10, y: 20 }, { x: 40, y: 60 }, page)).toEqual(expected);
    expect(drawnRect({ x: 40, y: 60 }, { x: 10, y: 20 }, page)).toEqual(expected);
    expect(drawnRect({ x: 40, y: 20 }, { x: 10, y: 60 }, page)).toEqual(expected);
  });

  it('stays on the page', () => {
    expect(drawnRect({ x: -20, y: -20 }, { x: 500, y: 500 }, page)).toEqual({
      x: 0,
      y: 0,
      width: 200,
      height: 100
    });
  });

  it('is nothing when it is too small: that was a click', () => {
    expect(drawnRect({ x: 10, y: 10 }, { x: 12, y: 80 }, page)).toBeNull();
    expect(drawnRect({ x: 10, y: 10 }, { x: 80, y: 12 }, page)).toBeNull();
  });
});

describe('boundsOf', () => {
  it('holds all the rectangles', () => {
    expect(
      boundsOf([
        { x: 10, y: 20, width: 10, height: 10 },
        { x: 50, y: 5, width: 20, height: 10 }
      ])
    ).toEqual({ x: 10, y: 5, width: 60, height: 25 });
  });
});
