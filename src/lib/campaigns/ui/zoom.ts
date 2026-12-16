/** The zoom of the media viewer: a fixed ladder, entered from wherever "fit" landed. */
export const ZOOM_STEPS = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4] as const;

/** Scale at which a picture fits the space, never enlarged. */
export const fitScale = (
  natural: { width: number; height: number },
  space: { width: number; height: number }
): number =>
  natural.width > 0 && natural.height > 0
    ? Math.min(1, space.width / natural.width, space.height / natural.height)
    : 1;

/** The next step above (1) or below (-1) a scale; the same at either end of the ladder. */
export function nextZoom(scale: number, direction: 1 | -1): number {
  // A scale within a hundredth of a step counts as that step.
  const next =
    direction === 1
      ? ZOOM_STEPS.find((step) => step > scale + 0.01)
      : ZOOM_STEPS.findLast((step) => step < scale - 0.01);
  return next ?? scale;
}
