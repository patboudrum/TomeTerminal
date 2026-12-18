/**
 * Magnetism: the edges and middles of the page and of the other zones attract the edges that
 * are being moved, within a few pixels on screen. Pure: the threshold is given in points.
 */
import type { PageSize, Rect } from '../template/types';
import type { Handle, Point } from './geometry';

/** What the zones can be aligned with, on one axis each. */
export interface Lines {
  readonly xs: readonly number[];
  readonly ys: readonly number[];
}

/** A line to draw while a zone is held on it. */
export interface Guide {
  readonly axis: 'x' | 'y';
  readonly at: number;
}

export interface Snapped<T> {
  readonly value: T;
  readonly guides: readonly Guide[];
}

/** Edges and middle of the page, and of every rectangle given (the other zones of the page). */
export function linesOf(page: PageSize, others: readonly Rect[]): Lines {
  const xs = [0, page.width / 2, page.width];
  const ys = [0, page.height / 2, page.height];
  for (const rect of others) {
    xs.push(rect.x, rect.x + rect.width / 2, rect.x + rect.width);
    ys.push(rect.y, rect.y + rect.height / 2, rect.y + rect.height);
  }
  return { xs, ys };
}

/** How far each of the values must move to reach the nearest line in reach; `undefined` if none. */
function pull(
  values: readonly number[],
  lines: readonly number[],
  threshold: number
): { shift: number; at: number } | undefined {
  let best: { shift: number; at: number } | undefined;
  for (const value of values) {
    for (const line of lines) {
      const shift = line - value;
      if (Math.abs(shift) <= threshold && (!best || Math.abs(shift) < Math.abs(best.shift))) {
        best = { shift, at: line };
      }
    }
  }
  return best;
}

const guidesOf = (x: { at: number } | undefined, y: { at: number } | undefined): Guide[] => [
  ...(x ? [{ axis: 'x' as const, at: x.at }] : []),
  ...(y ? [{ axis: 'y' as const, at: y.at }] : [])
];

/** A point drawn towards the lines. */
export function snapPoint(point: Point, lines: Lines, threshold: number): Snapped<Point> {
  const x = pull([point.x], lines.xs, threshold);
  const y = pull([point.y], lines.ys, threshold);
  return {
    value: { x: point.x + (x?.shift ?? 0), y: point.y + (y?.shift ?? 0) },
    guides: guidesOf(x, y)
  };
}

/** A rectangle that is moving: its sides and middle are drawn towards the lines, as a whole. */
export function snapMoved(rect: Rect, lines: Lines, threshold: number): Snapped<Rect> {
  const x = pull([rect.x, rect.x + rect.width / 2, rect.x + rect.width], lines.xs, threshold);
  const y = pull([rect.y, rect.y + rect.height / 2, rect.y + rect.height], lines.ys, threshold);
  return {
    value: { ...rect, x: rect.x + (x?.shift ?? 0), y: rect.y + (y?.shift ?? 0) },
    guides: guidesOf(x, y)
  };
}

/** A rectangle being resized: only the sides the handle holds are drawn towards the lines. */
export function snapResized(
  rect: Rect,
  handle: Handle,
  lines: Lines,
  threshold: number
): Snapped<Rect> {
  let left = rect.x;
  let top = rect.y;
  let right = rect.x + rect.width;
  let bottom = rect.y + rect.height;
  const guides: Guide[] = [];
  const moveX = (value: number) => {
    const found = pull([value], lines.xs, threshold);
    if (found) guides.push({ axis: 'x', at: found.at });
    return value + (found?.shift ?? 0);
  };
  const moveY = (value: number) => {
    const found = pull([value], lines.ys, threshold);
    if (found) guides.push({ axis: 'y', at: found.at });
    return value + (found?.shift ?? 0);
  };
  if (handle.includes('w')) left = moveX(left);
  if (handle.includes('e')) right = moveX(right);
  if (handle.includes('n')) top = moveY(top);
  if (handle.includes('s')) bottom = moveY(bottom);
  return { value: { x: left, y: top, width: right - left, height: bottom - top }, guides };
}
