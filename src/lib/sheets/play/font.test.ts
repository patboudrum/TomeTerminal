import { describe, expect, it } from 'vitest';
import { zone } from '../testing/template';
import { fontPoints } from './font';

const sized = (height: number, over = {}) =>
  zone({ rect: { x: 0, y: 0, width: 100, height }, ...over });

describe('fontPoints', () => {
  it('uses the corps the zone names', () => {
    expect(fontPoints(sized(30, { fontSize: 9 }))).toBe(9);
    expect(fontPoints(sized(30, { fontSize: 9, kind: 'multiline' }))).toBe(9);
  });

  it('fits a line to the height of its zone, between 6 and 12 points', () => {
    expect(fontPoints(sized(10))).toBe(7);
    expect(fontPoints(sized(30))).toBe(12);
    expect(fontPoints(sized(6))).toBe(6);
  });

  it('gives a paragraph its own corps whatever its height', () => {
    expect(fontPoints(sized(200, { kind: 'multiline' }))).toBe(10);
    expect(fontPoints(sized(8, { kind: 'multiline' }))).toBe(10);
  });
});
