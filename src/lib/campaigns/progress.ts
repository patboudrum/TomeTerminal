/** Clocks and gauges: their bounds and the shape of a clock. */
import type { ElementKind } from './types';

/** How many segments a clock may have, and how high a gauge may go. */
export const PROGRESS_SIZES = {
  clock: { min: 2, max: 12, initial: 6 },
  gauge: { min: 1, max: 999, initial: 10 }
} as const;
export type ProgressKind = keyof typeof PROGRESS_SIZES;

export const isProgressKind = (kind: ElementKind): kind is ProgressKind => kind in PROGRESS_SIZES;

/** Within 0 and the size, whatever was stored. */
export const clampValue = (value: number, size: number): number =>
  Math.min(Math.max(value, 0), size);

const whole = (value: number | null, min: number, max: number): value is number =>
  value !== null && Number.isInteger(value) && value >= min && value <= max;

/** What was typed in the form; an empty number field gives `null`. */
export function isValidProgress(
  kind: ProgressKind,
  value: number | null,
  size: number | null
): boolean {
  const { min, max } = PROGRESS_SIZES[kind];
  return whole(size, min, max) && whole(value, 0, size);
}

/** SVG path data of each segment of a clock, clockwise from the top, centred on (50, 50). */
export function clockSegments(size: number, radius: number): string[] {
  const point = (rank: number) => {
    const angle = (rank / size) * 2 * Math.PI;
    const x = 50 + radius * Math.sin(angle);
    const y = 50 - radius * Math.cos(angle);
    return `${x.toFixed(2)} ${y.toFixed(2)}`;
  };
  return Array.from(
    { length: size },
    (_, rank) => `M50 50L${point(rank)}A${radius} ${radius} 0 0 1 ${point(rank + 1)}Z`
  );
}
