import { describe, expect, it } from 'vitest';
import type { Zone } from '../template/types';
import { LEADING, layoutText, MIN_SIZE, tickPoints, tickWidth, type Measure } from './layout';

// Every character is half its corps wide.
const measure: Measure = (text, size) => text.length * size * 0.5;

const zone = (over: Partial<Zone> = {}): Zone => ({
  id: 'z',
  page: 0,
  rect: { x: 10, y: 20, width: 102, height: 20 },
  kind: 'text',
  variable: 'v',
  label: '',
  align: 'left',
  fontSize: 10,
  locked: false,
  ...over
});

describe('one line', () => {
  it('starts at the left of the zone, a point in, centred on its height', () => {
    const { lines, clipped } = layoutText(zone(), 'Élodie', measure);
    expect(clipped).toBe(false);
    expect(lines).toEqual([{ text: 'Élodie', x: 11, baseline: 20 + 10 + 3.5, size: 10 }]);
  });

  it('centres and right-aligns inside the zone', () => {
    // 4 characters at 10 points are 20 wide; the room is 100.
    expect(layoutText(zone({ align: 'center' }), 'abcd', measure).lines[0]!.x).toBe(11 + 40);
    expect(layoutText(zone({ align: 'right' }), 'abcd', measure).lines[0]!.x).toBe(11 + 80);
  });

  it('shrinks a line that is too wide to fit, and does not cut it', () => {
    // 40 characters at 10 points are 200 wide for a room of 100: corps 5.
    const { lines, clipped } = layoutText(zone(), 'x'.repeat(40), measure);
    expect(clipped).toBe(false);
    expect(lines[0]!.size).toBeCloseTo(5);
    expect(lines[0]!.text).toHaveLength(40);
  });

  it('cuts what does not fit even at the smallest corps, and says so', () => {
    const { lines, clipped } = layoutText(zone(), 'x'.repeat(100), measure);
    expect(clipped).toBe(true);
    expect(lines[0]!.size).toBe(MIN_SIZE);
    // 100 room / (5 * 0.5) = 40 characters.
    expect(lines[0]!.text).toBe('x'.repeat(40));
  });

  it('keeps at least one character of a zone narrower than a letter', () => {
    const narrow = zone({ rect: { x: 0, y: 0, width: 3, height: 10 } });
    expect(layoutText(narrow, 'abc', measure).lines[0]!.text).toBe('a');
  });

  it('writes a line on one line, whatever the whitespace', () => {
    expect(layoutText(zone(), '  a \n b ', measure).lines[0]!.text).toBe('a b');
  });

  it('fits its corps to the height when the zone names none', () => {
    const { lines } = layoutText(zone({ fontSize: null }), 'a', measure);
    expect(lines[0]!.size).toBeCloseTo(12);
  });
});

describe('a paragraph', () => {
  const para = (over: Partial<Zone> = {}) =>
    zone({ kind: 'multiline', rect: { x: 0, y: 0, width: 62, height: 100 }, ...over });

  it('wraps at words, a line after the other', () => {
    // Room 60 = 12 characters at corps 10.
    const { lines, clipped } = layoutText(para(), 'one two three four five', measure);
    expect(clipped).toBe(false);
    expect(lines.map((line) => line.text)).toEqual(['one two', 'three four', 'five']);
    expect(lines.map((line) => line.baseline)).toEqual([11, 11 + 10 * LEADING, 11 + 20 * LEADING]);
  });

  it('keeps the line breaks the player typed, and a blank line', () => {
    const { lines } = layoutText(para(), 'a\r\n\r\nb\nc', measure);
    expect(lines.map((line) => line.text)).toEqual(['a', 'b', 'c']);
    expect(lines[1]!.baseline).toBeCloseTo(11 + 2 * 10 * LEADING);
  });

  it('breaks a word wider than the zone', () => {
    const { lines } = layoutText(para(), 'x'.repeat(30), measure);
    expect(lines.map((line) => line.text)).toEqual(['x'.repeat(12), 'x'.repeat(12), 'x'.repeat(6)]);
  });

  it('breaks a long word after the text before it', () => {
    const { lines } = layoutText(para(), `ab ${'x'.repeat(14)}`, measure);
    expect(lines.map((line) => line.text)).toEqual(['ab', 'x'.repeat(12), 'xx']);
  });

  it('aligns every line', () => {
    const { lines } = layoutText(para({ align: 'right' }), 'ab\nabcd', measure);
    expect(lines.map((line) => line.x)).toEqual([1 + 50, 1 + 40]);
  });

  it('stops at the bottom of the zone and says what was left out', () => {
    // Height 30 at corps 10 holds lines at 11, 23 and 35 > 30: two lines.
    const small = para({ rect: { x: 0, y: 0, width: 62, height: 30 } });
    const { lines, clipped } = layoutText(small, 'a\nb\nc\nd', measure);
    expect(lines.map((line) => line.text)).toEqual(['a', 'b']);
    expect(clipped).toBe(true);
  });

  it('is not clipped by the blank lines it leaves out', () => {
    const small = para({ rect: { x: 0, y: 0, width: 62, height: 30 } });
    expect(layoutText(small, 'a\nb\n\n\n', measure).clipped).toBe(false);
  });

  it('writes nothing in a zone too short for a line, and says so', () => {
    const flat = para({ rect: { x: 0, y: 0, width: 62, height: 5 } });
    expect(layoutText(flat, 'a', measure)).toEqual({ lines: [], clipped: true });
  });

  it('writes an empty text as nothing', () => {
    expect(layoutText(para(), '', measure)).toEqual({ lines: [], clipped: false });
  });
});

describe('a tick', () => {
  it('has three corners inside the box, and a stroke that follows its size', () => {
    const rect = { x: 10, y: 20, width: 10, height: 10 };
    const points = tickPoints(rect);
    expect(points).toHaveLength(3);
    for (const [x, y] of points) {
      expect(x).toBeGreaterThan(10);
      expect(x).toBeLessThan(20);
      expect(y).toBeGreaterThan(20);
      expect(y).toBeLessThan(30);
    }
    expect(tickWidth(rect)).toBeCloseTo(1.2);
    expect(tickWidth({ ...rect, width: 1, height: 1 })).toBe(0.6);
    expect(tickWidth({ ...rect, width: 100, height: 100 })).toBe(2.5);
  });
});
