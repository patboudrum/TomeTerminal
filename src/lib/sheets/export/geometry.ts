/**
 * From the page as it is shown (points, origin at the top left, y down, rotation applied: where
 * the zones are, ADR-045) to the page as the PDF holds it (user space, origin at the bottom left
 * of the crop box, before the page's own rotation). Pure.
 */

/** A page's crop box in user space, and the rotation the page is shown with. */
export interface PageBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** A multiple of 90, clockwise; any integer, normalised by `quarterTurns`. */
  readonly rotation: number;
}

export type Turn = 0 | 90 | 180 | 270;

/** The rotation of a page as one of four: PDF accepts any multiple of 90, negative included. */
export function quarterTurns(rotation: number): Turn {
  const turn = ((Math.round(rotation / 90) % 4) + 4) % 4;
  return (turn * 90) as Turn;
}

/** The size of the page as shown: the crop box, turned on its side for a quarter turn. */
export function shownSize(box: PageBox): { readonly width: number; readonly height: number } {
  const sideways = quarterTurns(box.rotation) % 180 !== 0;
  return sideways
    ? { width: box.height, height: box.width }
    : { width: box.width, height: box.height };
}

/** A point of the page as shown, in user space. */
export function toUser(
  box: PageBox,
  x: number,
  y: number
): { readonly x: number; readonly y: number } {
  switch (quarterTurns(box.rotation)) {
    case 0:
      return { x: box.x + x, y: box.y + box.height - y };
    case 90:
      return { x: box.x + y, y: box.y + x };
    case 180:
      return { x: box.x + box.width - x, y: box.y + y };
    case 270:
      return { x: box.x + box.width - y, y: box.y + box.height - x };
  }
}

/**
 * The angle, in degrees counter-clockwise in user space, that a line of text must have to read
 * left to right on the page as shown.
 */
export const textAngle = (box: PageBox): Turn => quarterTurns(box.rotation);
