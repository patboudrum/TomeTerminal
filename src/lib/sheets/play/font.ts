import type { Zone } from '../template/types';

/** Corps of a paragraph whose zone does not name one. */
const PARAGRAPH = 10;
/** Largest corps a one-line zone fits to itself. */
const FIT_MAX = 12;
const FIT_MIN = 6;

/** The corps of the text typed in a zone, in points: its own, or one that fits its height. */
export function fontPoints(zone: Pick<Zone, 'kind' | 'fontSize' | 'rect'>): number {
  if (zone.fontSize !== null) return zone.fontSize;
  if (zone.kind === 'multiline') return PARAGRAPH;
  return Math.max(FIT_MIN, Math.min(FIT_MAX, zone.rect.height * 0.7));
}

/**
 * The colour of what is typed on a sheet. The paper is white whatever the skin (`pdf.ts`), so the
 * ink is dark whatever the skin: not a skin colour.
 */
export const INK = '#1b1b1b';
