/**
 * What a pointer drag does to the zones: pure, from where it started and how far it went (in
 * points), so that the screen only has to convert pixels. The result is a preview: nothing is
 * changed until the drag ends.
 */
import type { PageSize, Rect } from '../template/types';
import { boundsOf, drawnRect, moveRect, resizeRect, type Handle, type Point } from './geometry';
import { snapMoved, snapPoint, snapResized, type Guide, type Lines } from './snap';

export type Drag =
  /** On empty paper: a new zone is drawn from where the pointer went down. */
  | { readonly type: 'draw'; readonly page: number; readonly from: Point }
  /** One or more zones of one page, held by one of them. */
  | {
      readonly type: 'move';
      readonly page: number;
      readonly origin: ReadonlyMap<string, Rect>;
    }
  | {
      readonly type: 'resize';
      readonly page: number;
      readonly id: string;
      readonly handle: Handle;
      readonly origin: Rect;
    };

export interface DragContext {
  readonly size: PageSize;
  /** What may attract; `undefined` when magnetism is off (or held off by the player). */
  readonly lines?: Lines;
  /** Reach of the magnetism, in points. */
  readonly threshold: number;
}

export interface Preview {
  /** The new rectangle of every zone being moved or resized. */
  readonly rects: ReadonlyMap<string, Rect>;
  /** The zone being drawn, when it is already big enough to be one. */
  readonly drawn: Rect | null;
  readonly guides: readonly Guide[];
}

const NONE: readonly Guide[] = [];

/** Where a drag has got to, `dx` and `dy` points from where it started. */
export function previewDrag(drag: Drag, dx: number, dy: number, context: DragContext): Preview {
  const { size, lines, threshold } = context;
  if (drag.type === 'draw') {
    const end = { x: drag.from.x + dx, y: drag.from.y + dy };
    const from = lines
      ? snapPoint(drag.from, lines, threshold)
      : { value: drag.from, guides: NONE };
    const to = lines ? snapPoint(end, lines, threshold) : { value: end, guides: NONE };
    const drawn = drawnRect(from.value, to.value, size);
    return {
      rects: new Map(),
      drawn,
      guides: drawn ? [...from.guides, ...to.guides] : NONE
    };
  }
  if (drag.type === 'resize') {
    const resized = resizeRect(drag.origin, drag.handle, dx, dy, size);
    const snapped = lines ? snapResized(resized, drag.handle, lines, threshold) : undefined;
    // Held to the page and to the least size again: the magnet may have pulled past them.
    const rect = snapped ? resizeRect(snapped.value, drag.handle, 0, 0, size) : resized;
    return { rects: new Map([[drag.id, rect]]), drawn: null, guides: snapped?.guides ?? NONE };
  }
  // Moved as one block, so that the zones keep their places among themselves.
  const bounds = boundsOf([...drag.origin.values()]);
  const moved = moveRect(bounds, dx, dy, size);
  const snapped = lines ? snapMoved(moved, lines, threshold) : undefined;
  const target = snapped ? moveRect(snapped.value, 0, 0, size) : moved;
  const shiftX = target.x - bounds.x;
  const shiftY = target.y - bounds.y;
  const rects = new Map<string, Rect>();
  for (const [id, rect] of drag.origin) {
    rects.set(id, moveRect(rect, shiftX, shiftY, size));
  }
  return { rects, drawn: null, guides: snapped?.guides ?? NONE };
}
