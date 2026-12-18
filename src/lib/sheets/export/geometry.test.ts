import { describe, expect, it } from 'vitest';
import { quarterTurns, shownSize, textAngle, toUser, type PageBox } from './geometry';

// A page 200 wide and 100 tall in user space, its crop box starting at (10, 20).
const box = (rotation: number): PageBox => ({ x: 10, y: 20, width: 200, height: 100, rotation });

describe('page geometry', () => {
  it('normalises any multiple of 90 to a quarter turn', () => {
    expect([0, 90, 180, 270, 360, -90, -180, 450, 89].map(quarterTurns)).toEqual([
      0, 90, 180, 270, 0, 270, 180, 90, 90
    ]);
  });

  it('turns the shown size on its side for a quarter turn', () => {
    expect(shownSize(box(0))).toEqual({ width: 200, height: 100 });
    expect(shownSize(box(90))).toEqual({ width: 100, height: 200 });
    expect(shownSize(box(180))).toEqual({ width: 200, height: 100 });
    expect(shownSize(box(270))).toEqual({ width: 100, height: 200 });
  });

  it('puts the top left of the shown page at the right corner of user space', () => {
    // Unrotated: the top left is the top left. Clockwise 90: the bottom left. 180: the bottom
    // right. 270: the top right.
    expect(toUser(box(0), 0, 0)).toEqual({ x: 10, y: 120 });
    expect(toUser(box(90), 0, 0)).toEqual({ x: 10, y: 20 });
    expect(toUser(box(180), 0, 0)).toEqual({ x: 210, y: 20 });
    expect(toUser(box(270), 0, 0)).toEqual({ x: 210, y: 120 });
  });

  it('moves right and down on the shown page along the right axes', () => {
    expect(toUser(box(0), 5, 7)).toEqual({ x: 15, y: 113 });
    expect(toUser(box(90), 5, 7)).toEqual({ x: 17, y: 25 });
    expect(toUser(box(180), 5, 7)).toEqual({ x: 205, y: 27 });
    expect(toUser(box(270), 5, 7)).toEqual({ x: 203, y: 115 });
  });

  it('writes text at the angle of the page', () => {
    expect([0, 90, 180, 270, -90].map((rotation) => textAngle(box(rotation)))).toEqual([
      0, 90, 180, 270, 270
    ]);
  });
});
