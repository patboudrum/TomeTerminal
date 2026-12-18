import { describe, expect, it } from 'vitest';
import { previewDrag, type Drag } from './drag';
import { linesOf } from './snap';

const size = { width: 200, height: 100 };
const none = { size, threshold: 5 };
const a = { x: 20, y: 20, width: 40, height: 20 };
const b = { x: 80, y: 60, width: 30, height: 20 };
const lines = linesOf(size, [{ x: 150, y: 10, width: 20, height: 20 }]);

describe('drawing', () => {
  const draw: Drag = { type: 'draw', page: 0, from: { x: 10, y: 10 } };

  it('draws the rectangle between the start and the pointer', () => {
    const { drawn, rects, guides } = previewDrag(draw, 40, 30, none);
    expect(drawn).toEqual({ x: 10, y: 10, width: 40, height: 30 });
    expect(rects.size).toBe(0);
    expect(guides).toEqual([]);
  });

  it('is nothing while it is still a click', () => {
    expect(previewDrag(draw, 2, 2, none).drawn).toBeNull();
  });

  it('is drawn to the lines at both ends, and says which', () => {
    const { drawn, guides } = previewDrag(draw, 138, 40, { ...none, lines });
    expect(drawn).toEqual({ x: 10, y: 10, width: 140, height: 40 });
    expect(guides).toContainEqual({ axis: 'x', at: 150 });
    expect(guides).toContainEqual({ axis: 'y', at: 50 });
  });

  it('shows no guide for what is not drawn yet', () => {
    expect(previewDrag(draw, 1, 1, { ...none, lines }).guides).toEqual([]);
  });
});

describe('moving', () => {
  const origin = new Map([
    ['a', a],
    ['b', b]
  ]);
  const move: Drag = { type: 'move', page: 0, origin };

  it('moves every zone by the same distance', () => {
    const { rects } = previewDrag(move, 10, 5, none);
    expect(rects.get('a')).toEqual({ ...a, x: 30, y: 25 });
    expect(rects.get('b')).toEqual({ ...b, x: 90, y: 65 });
  });

  it('stops the whole group when one of them reaches the edge, so that it keeps its shape', () => {
    const { rects } = previewDrag(move, 1000, 0, none);
    expect(rects.get('b')?.x).toBe(170);
    expect(rects.get('a')?.x).toBe(110);
  });

  it('is drawn to the lines as one block', () => {
    // The group spans x 20..110: moved by 38 its right side is at 148, 2 short of the line at 150.
    const { rects, guides } = previewDrag(move, 38, 0, { ...none, lines });
    expect(rects.get('a')?.x).toBe(60);
    expect(rects.get('b')?.x).toBe(120);
    expect(guides).toContainEqual({ axis: 'x', at: 150 });
  });

  it('can be held off from the lines', () => {
    const { rects, guides } = previewDrag(move, 38, 0, none);
    expect(rects.get('a')?.x).toBe(58);
    expect(guides).toEqual([]);
  });

  it('moves a single zone as well', () => {
    const one: Drag = { type: 'move', page: 0, origin: new Map([['a', a]]) };
    expect(previewDrag(one, -5, -5, none).rects.get('a')).toEqual({ ...a, x: 15, y: 15 });
  });
});

describe('resizing', () => {
  const resize: Drag = { type: 'resize', page: 0, id: 'a', handle: 'se', origin: a };

  it('gives the zone its new rectangle', () => {
    const { rects, drawn, guides } = previewDrag(resize, 10, 5, none);
    expect(rects.get('a')).toEqual({ ...a, width: 50, height: 25 });
    expect(drawn).toBeNull();
    expect(guides).toEqual([]);
  });

  it('is drawn to the lines by the sides it holds', () => {
    const { rects, guides } = previewDrag(resize, 88, 0, { ...none, lines });
    expect(rects.get('a')).toEqual({ ...a, width: 130 });
    expect(guides).toContainEqual({ axis: 'x', at: 150 });
  });

  it('is held to the least size and the page after the magnet', () => {
    const tiny: Drag = { type: 'resize', page: 0, id: 'a', handle: 'e', origin: a };
    const { rects } = previewDrag(tiny, -36, 0, {
      ...none,
      lines: { xs: [21], ys: [] },
      threshold: 10
    });
    expect(rects.get('a')?.width).toBe(6);
  });
});
