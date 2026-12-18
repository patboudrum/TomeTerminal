/** The zoom of a sheet: a ladder of steps, and two ways to fit the page to the space. */
export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 4;
export const ZOOM_STEPS = [MIN_ZOOM, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, MAX_ZOOM] as const;

/** `width`: the width of the space; `page`: the whole first page; a number: that scale. */
export type ZoomMode = 'width' | 'page' | number;

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** Room left around a page in the viewer, in CSS pixels, on each side. */
export const MARGIN = 16;

const clamp = (scale: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale));

/** The scale a mode gives to a page, in CSS pixels per PDF point; a fit never enlarges past 400 %. */
export function scaleFor(mode: ZoomMode, page: Size, space: Size): number {
  if (typeof mode === 'number') return clamp(mode);
  if (page.width <= 0 || page.height <= 0) return 1;
  const width = Math.max(1, space.width - 2 * MARGIN) / page.width;
  const height = Math.max(1, space.height - 2 * MARGIN) / page.height;
  return clamp(mode === 'width' ? width : Math.min(width, height));
}

/** The next step above (1) or below (-1) a scale; the same at either end of the ladder. */
export function nextZoom(scale: number, direction: 1 | -1): number {
  // A scale within a hundredth of a step counts as that step.
  const next =
    direction === 1
      ? ZOOM_STEPS.find((step) => step > scale + 0.01)
      : ZOOM_STEPS.findLast((step) => step < scale - 0.01);
  return next ?? clamp(scale);
}
