import { describe, expect, it } from 'vitest';
import { linesOf, snapMoved, snapPoint, snapResized } from './snap';

const page = { width: 200, height: 100 };
const other = { x: 100, y: 30, width: 40, height: 20 };
const lines = linesOf(page, [other]);

describe('linesOf', () => {
  it('has the edges and middle of the page and of every zone', () => {
    expect(lines.xs).toEqual([0, 100, 200, 100, 120, 140]);
    expect(lines.ys).toEqual([0, 50, 100, 30, 40, 50]);
    expect(linesOf(page, [])).toEqual({ xs: [0, 100, 200], ys: [0, 50, 100] });
  });
});

describe('snapPoint', () => {
  it('is drawn to a line within reach, on each axis on its own', () => {
    expect(snapPoint({ x: 103, y: 80 }, lines, 5)).toEqual({
      value: { x: 100, y: 80 },
      guides: [{ axis: 'x', at: 100 }]
    });
    expect(snapPoint({ x: 150, y: 28 }, lines, 5)).toEqual({
      value: { x: 150, y: 30 },
      guides: [{ axis: 'y', at: 30 }]
    });
  });

  it('stays where it is out of reach', () => {
    expect(snapPoint({ x: 70, y: 75 }, lines, 5)).toEqual({ value: { x: 70, y: 75 }, guides: [] });
  });

  it('takes the nearest of two lines', () => {
    expect(snapPoint({ x: 118, y: 0 }, lines, 5).value.x).toBe(120);
    expect(snapPoint({ x: 121, y: 0 }, lines, 5).value.x).toBe(120);
  });
});

describe('snapMoved', () => {
  it('aligns the side, or the middle, that comes within reach', () => {
    const left = snapMoved({ x: 97, y: 70, width: 20, height: 10 }, lines, 5);
    expect(left.value).toMatchObject({ x: 100, y: 70 });
    expect(left.guides).toEqual([{ axis: 'x', at: 100 }]);
    const middle = snapMoved({ x: 40, y: 20, width: 20, height: 20 }, lines, 5);
    // Its middle is at y = 30, which is the top of the other zone.
    expect(middle.value).toMatchObject({ x: 40, y: 20 });
    expect(middle.guides).toEqual([{ axis: 'y', at: 30 }]);
  });

  it('keeps its size', () => {
    const moved = snapMoved({ x: 1, y: 2, width: 20, height: 10 }, lines, 5);
    expect(moved.value).toEqual({ x: 0, y: 0, width: 20, height: 10 });
  });

  it('does nothing out of reach', () => {
    const rect = { x: 20, y: 65, width: 20, height: 10 };
    expect(snapMoved(rect, lines, 1)).toEqual({ value: rect, guides: [] });
  });
});

describe('snapResized', () => {
  const rect = { x: 20, y: 10, width: 77, height: 17 };

  it('draws only the sides the handle holds', () => {
    const east = snapResized(rect, 'e', lines, 5);
    expect(east.value).toEqual({ x: 20, y: 10, width: 80, height: 17 });
    expect(east.guides).toEqual([{ axis: 'x', at: 100 }]);
    const south = snapResized(rect, 's', lines, 5);
    expect(south.value).toEqual({ x: 20, y: 10, width: 77, height: 20 });
    expect(south.guides).toEqual([{ axis: 'y', at: 30 }]);
  });

  it('can draw two sides at a corner, and the west and north sides', () => {
    const corner = snapResized({ x: 3, y: 2, width: 94, height: 25 }, 'nw', lines, 5);
    expect(corner.value).toEqual({ x: 0, y: 0, width: 97, height: 27 });
    expect(corner.guides).toEqual([
      { axis: 'x', at: 0 },
      { axis: 'y', at: 0 }
    ]);
  });

  it('leaves a side that is out of reach', () => {
    const far = snapResized({ x: 20, y: 60, width: 40, height: 10 }, 'se', lines, 2);
    expect(far).toEqual({ value: { x: 20, y: 60, width: 40, height: 10 }, guides: [] });
  });
});
