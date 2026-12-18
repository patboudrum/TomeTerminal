/**
 * Rectangles of the editor, in points on the page as shown (see `Rect`). Pure: the screen only
 * converts pixels to points, and these keep every zone on its page and no smaller than a grip.
 */
import type { PageSize, Rect } from '../template/types';

/** Smallest side of a zone, in points: below it the handles could not be told apart. */
export const MIN_SIZE = 6;

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** The corners and sides of a rectangle that can be dragged. */
export type Handle = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';
export const HANDLES: readonly Handle[] = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];

/** Coordinates are kept to a hundredth of a point: enough to be exact, short to store. */
export const round = (value: number): number => Math.round(value * 100) / 100;

export const sameRect = (a: Rect, b: Rect): boolean =>
  a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

export const roundRect = (rect: Rect): Rect => ({
  x: round(rect.x),
  y: round(rect.y),
  width: round(rect.width),
  height: round(rect.height)
});

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** The rectangle moved to the page, and cut down to it when it is larger. */
export function clampRect(rect: Rect, page: PageSize): Rect {
  const width = clamp(rect.width, MIN_SIZE, page.width);
  const height = clamp(rect.height, MIN_SIZE, page.height);
  return roundRect({
    x: clamp(rect.x, 0, page.width - width),
    y: clamp(rect.y, 0, page.height - height),
    width,
    height
  });
}

/** The rectangle moved by a distance, stopped by the edges of the page. */
export const moveRect = (rect: Rect, dx: number, dy: number, page: PageSize): Rect =>
  clampRect({ ...rect, x: rect.x + dx, y: rect.y + dy }, page);

/** The rectangle with the edges a handle holds moved by a distance, never past the page or a grip. */
export function resizeRect(
  rect: Rect,
  handle: Handle,
  dx: number,
  dy: number,
  page: PageSize
): Rect {
  let left = rect.x;
  let top = rect.y;
  let right = rect.x + rect.width;
  let bottom = rect.y + rect.height;
  if (handle.includes('w')) left = clamp(left + dx, 0, right - MIN_SIZE);
  if (handle.includes('e')) right = clamp(right + dx, left + MIN_SIZE, page.width);
  if (handle.includes('n')) top = clamp(top + dy, 0, bottom - MIN_SIZE);
  if (handle.includes('s')) bottom = clamp(bottom + dy, top + MIN_SIZE, page.height);
  return roundRect({ x: left, y: top, width: right - left, height: bottom - top });
}

/**
 * The rectangle drawn from one point to another, whichever way the pointer went, on the page.
 * `null` when it is too small to be a zone: a click, not a drawing.
 */
export function drawnRect(from: Point, to: Point, page: PageSize): Rect | null {
  const left = clamp(Math.min(from.x, to.x), 0, page.width);
  const right = clamp(Math.max(from.x, to.x), 0, page.width);
  const top = clamp(Math.min(from.y, to.y), 0, page.height);
  const bottom = clamp(Math.max(from.y, to.y), 0, page.height);
  if (right - left < MIN_SIZE || bottom - top < MIN_SIZE) return null;
  return roundRect({ x: left, y: top, width: right - left, height: bottom - top });
}

/** The smallest rectangle that holds all of them. */
export function boundsOf(rects: readonly Rect[]): Rect {
  const left = Math.min(...rects.map((rect) => rect.x));
  const top = Math.min(...rects.map((rect) => rect.y));
  const right = Math.max(...rects.map((rect) => rect.x + rect.width));
  const bottom = Math.max(...rects.map((rect) => rect.y + rect.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}
