/**
 * Where the text of a zone is written on the page as shown: pure, given a way to measure a text
 * (the font is not known here). One line is shrunk to fit its zone; a paragraph is wrapped and
 * cut at the bottom. What does not fit is cut, and said.
 */
import { fontPoints } from '../play/font';
import type { Rect, Zone } from '../template/types';

/** The width of a text at a corps, in points. */
export type Measure = (text: string, size: number) => number;

export interface PlacedLine {
  readonly text: string;
  /** Left end of the line, and its baseline, on the page as shown. */
  readonly x: number;
  readonly baseline: number;
  readonly size: number;
}

export interface Laid {
  readonly lines: readonly PlacedLine[];
  /** Some of the text was left out: it did not fit. */
  readonly clipped: boolean;
}

/** Smallest corps a line is shrunk to before it is cut. */
export const MIN_SIZE = 5;
/** A paragraph's line height over its corps. */
export const LEADING = 1.2;
/** Space kept between the text and the edge of its zone, in points. */
const INSET = 1;

type ZoneLook = Pick<Zone, 'kind' | 'fontSize' | 'rect' | 'align'>;

function startOf(rect: Rect, width: number, align: Zone['align']): number {
  const free = rect.width - 2 * INSET - width;
  const shift = align === 'center' ? free / 2 : align === 'right' ? free : 0;
  return rect.x + INSET + Math.max(0, shift);
}

/** The longest start of `text` that fits `width` at `size`; at least one character. */
function cut(text: string, width: number, size: number, measure: Measure): string {
  let end = text.length;
  while (end > 1 && measure(text.slice(0, end), size) > width) end--;
  return text.slice(0, end);
}

function oneLine(zone: ZoneLook, text: string, measure: Measure): Laid {
  const { rect } = zone;
  const room = rect.width - 2 * INSET;
  let size = fontPoints(zone);
  let line = text.replace(/\s+/g, ' ').trim();
  const wide = measure(line, size);
  if (wide > room) size = Math.max(MIN_SIZE, (size * room) / wide);
  let clipped = false;
  if (measure(line, size) > room) {
    line = cut(line, room, size, measure);
    clipped = true;
  }
  return {
    lines: [
      {
        text: line,
        x: startOf(rect, measure(line, size), zone.align),
        baseline: rect.y + rect.height / 2 + size * 0.35,
        size
      }
    ],
    clipped
  };
}

/** The words of a paragraph in lines no wider than `width`; a word wider than that is broken. */
function wrap(text: string, width: number, size: number, measure: Measure): string[] {
  const lines: string[] = [];
  for (const paragraph of text.replace(/\r\n?/g, '\n').split('\n')) {
    let line = '';
    for (const word of paragraph.split(/ +/).filter(Boolean)) {
      const joined = line ? `${line} ${word}` : word;
      if (measure(joined, size) <= width) {
        line = joined;
        continue;
      }
      if (line) lines.push(line);
      let rest = word;
      while (measure(rest, size) > width && rest.length > 1) {
        const head = cut(rest, width, size, measure);
        lines.push(head);
        rest = rest.slice(head.length);
      }
      line = rest;
    }
    lines.push(line);
  }
  return lines;
}

function paragraph(zone: ZoneLook, text: string, measure: Measure): Laid {
  const { rect } = zone;
  const size = fontPoints(zone);
  const wrapped = wrap(text, rect.width - 2 * INSET, size, measure);
  const lines: PlacedLine[] = [];
  for (const [index, line] of wrapped.entries()) {
    const baseline = rect.y + INSET + size + index * size * LEADING;
    if (baseline > rect.y + rect.height) break;
    if (line)
      lines.push({ text: line, x: startOf(rect, measure(line, size), zone.align), baseline, size });
  }
  const shown = Math.min(
    wrapped.length,
    Math.max(0, Math.floor((rect.height - INSET - size) / (size * LEADING)) + 1)
  );
  return { lines, clipped: wrapped.slice(shown).some((line) => line !== '') };
}

/** Where to write `text` in a zone: one line for most kinds, a paragraph for `multiline`. */
export function layoutText(zone: ZoneLook, text: string, measure: Measure): Laid {
  return zone.kind === 'multiline' ? paragraph(zone, text, measure) : oneLine(zone, text, measure);
}

/** The corners of a tick that fits a box: a short stroke down, then a long one up. */
export function tickPoints(rect: Rect): readonly (readonly [number, number])[] {
  const at = (u: number, v: number): [number, number] => [
    rect.x + rect.width * u,
    rect.y + rect.height * v
  ];
  return [at(0.2, 0.55), at(0.42, 0.8), at(0.82, 0.22)];
}

/** How thick the tick is drawn, in points. */
export const tickWidth = (rect: Rect): number =>
  Math.max(0.6, Math.min(2.5, Math.min(rect.width, rect.height) * 0.12));
