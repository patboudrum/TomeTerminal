import { MARGIN, type Size } from './zoom';

/** Where each page sits in the scrolling column, for a scale. Pages are centred, one per row. */
export interface Layout {
  /** Top of each page, from the top of the column. */
  readonly tops: readonly number[];
  /** Size of each page on screen, in CSS pixels. */
  readonly sizes: readonly Size[];
  /** Height of the whole column. */
  readonly height: number;
  /** Width of the widest page, margins included. */
  readonly width: number;
}

export function layoutPages(pages: readonly Size[], scale: number): Layout {
  const sizes = pages.map(({ width, height }) => ({
    width: width * scale,
    height: height * scale
  }));
  const tops: number[] = [];
  let top = MARGIN;
  for (const size of sizes) {
    tops.push(top);
    top += size.height + MARGIN;
  }
  return {
    tops,
    sizes,
    height: top,
    width: Math.max(0, ...sizes.map((size) => size.width)) + 2 * MARGIN
  };
}

/** Pages that touch a band of the column, from `scrollTop` over `viewport`, widened by `reach`. */
export function pagesInView(
  layout: Layout,
  scrollTop: number,
  viewport: number,
  reach = 0
): number[] {
  const from = scrollTop - reach;
  const to = scrollTop + viewport + reach;
  const found: number[] = [];
  layout.tops.forEach((top, page) => {
    if (top + layout.sizes[page]!.height >= from && top <= to) found.push(page);
  });
  return found;
}

/** The page that holds the middle of the viewport, or the nearest: the one "being read". */
export function currentPage(layout: Layout, scrollTop: number, viewport: number): number {
  const middle = scrollTop + viewport / 2;
  let page = 0;
  layout.tops.forEach((top, index) => {
    if (top <= middle) page = index;
  });
  return page;
}

/** Scroll position that brings a page to the top of the viewport. */
export const scrollTopOf = (layout: Layout, page: number): number =>
  Math.max(0, (layout.tops[page] ?? MARGIN) - MARGIN);

/**
 * The most pixels a canvas may hold. Browsers refuse or blank larger ones (WebKit stops at
 * 16 M, WebView2 at 268 M); this keeps a page at 400 % on a high-density screen within memory.
 */
export const MAX_CANVAS_PIXELS = 16 * 1024 * 1024;

/** Pixel size of the canvas for a page on screen: sharp on dense screens, never beyond the cap. */
export function canvasSize(size: Size, pixelRatio: number): { width: number; height: number } {
  const ratio = Math.max(1, pixelRatio);
  const area = size.width * ratio * size.height * ratio;
  const shrink = area > MAX_CANVAS_PIXELS ? Math.sqrt(MAX_CANVAS_PIXELS / area) : 1;
  return {
    width: Math.max(1, Math.floor(size.width * ratio * shrink)),
    height: Math.max(1, Math.floor(size.height * ratio * shrink))
  };
}
