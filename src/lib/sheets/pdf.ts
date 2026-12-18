/** The PDF engine behind the sheets screen: pdf.js, loaded on first use and kept at arm's length. */
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist';
import { toFormField, type FormField } from './acroform/read';
import { canvasSize } from './layout';
import type { Size } from './zoom';

type PdfJs = typeof import('pdfjs-dist');

/** What the screen needs to know of a PDF: no pdf.js type leaves this module. */
export interface PdfDocument {
  readonly pageCount: number;
  /** Size of each page at 100 %, in CSS pixels (96 per inch), rotation applied. */
  readonly sizes: readonly Size[];
  /** Draws a page into a canvas, sized for the scale; `cancel` abandons a render that is no longer wanted. */
  render(page: number, canvas: HTMLCanvasElement, size: Size, pixelRatio: number): PdfRender;
  /** The form fields (AcroForm widgets) of every page, in points on the pages as shown. */
  fields(limit?: number): Promise<readonly FormField[]>;
  /** Releases what pdf.js holds for a page that is no longer on screen. */
  release(page: number): void;
  /** Frees the document and the worker. Nothing may be used afterwards. */
  destroy(): Promise<void>;
}

export interface PdfRender {
  /** Resolves when drawn; also when cancelled, with nothing drawn. */
  readonly done: Promise<void>;
  cancel(): void;
}

/** Why a file cannot be shown: a password is needed, or it is not a readable PDF. */
export type OpenFailure = 'encrypted' | 'invalid';

export class PdfOpenError extends Error {
  constructor(readonly reason: OpenFailure) {
    super(`cannot open the PDF: ${reason}`);
    this.name = 'PdfOpenError';
  }
}

export interface PdfEngine {
  open(bytes: Uint8Array): Promise<PdfDocument>;
}

/** Where pdf.js finds what it loads on demand (fonts, CMaps, wasm decoders); ends with `/`. */
export interface PdfAssets {
  readonly wasm: string;
  readonly cmaps: string;
  readonly fonts: string;
  readonly icc: string;
}

/** Most widgets read from one PDF: a form with more is not a sheet, and would only fill memory. */
export const MAX_FIELDS = 10_000;

/** The colour of the paper a page is drawn on; not a skin colour. */
const PAPER = '#ffffff';

/** 96 CSS pixels per inch over 72 points per inch: a page at 100 % has its printed size. */
export const CSS_UNITS = 96 / 72;

export function createPdfEngine(load: () => Promise<PdfJs>, assets?: PdfAssets): PdfEngine {
  return {
    async open(bytes) {
      const pdfjs = await load();
      // pdf.js takes the buffer it is given: leave the caller its own bytes.
      const task = pdfjs.getDocument({
        data: bytes.slice(),
        ...(assets && {
          wasmUrl: assets.wasm,
          cMapUrl: assets.cmaps,
          cMapPacked: true,
          standardFontDataUrl: assets.fonts,
          iccUrl: assets.icc
        }),
        // Fonts must not depend on the machine: a sheet looks the same everywhere.
        useSystemFonts: false
      });
      try {
        return await wrap(task, await task.promise);
      } catch (error) {
        await task.destroy().catch(() => undefined);
        throw failure(error);
      }
    }
  };
}

function failure(error: unknown): PdfOpenError {
  const name = (error as { name?: string } | null)?.name;
  return new PdfOpenError(name === 'PasswordException' ? 'encrypted' : 'invalid');
}

async function wrap(task: PDFDocumentLoadingTask, doc: PDFDocumentProxy): Promise<PdfDocument> {
  const sizes: Size[] = [];
  for (let number = 1; number <= doc.numPages; number++) {
    const page = await doc.getPage(number);
    const { width, height } = page.getViewport({ scale: CSS_UNITS });
    sizes.push({ width, height });
    page.cleanup();
  }
  let destroyed = false;
  return {
    pageCount: doc.numPages,
    sizes,
    render(index, canvas, size, pixelRatio) {
      const target = canvasSize(size, pixelRatio);
      canvas.width = target.width;
      canvas.height = target.height;
      let cancelled = false;
      let cancel = () => {
        cancelled = true;
      };
      const done = (async () => {
        const page = await doc.getPage(index + 1);
        if (cancelled || destroyed) return;
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: target.width / base.width });
        // A PDF assumes white paper, whatever the skin: transparent, it would show the skin through.
        const rendering = page.render({ canvas, viewport, background: PAPER });
        cancel = () => {
          cancelled = true;
          rendering.cancel();
        };
        try {
          await rendering.promise;
        } catch (error) {
          // Abandoning a render is not a failure.
          if ((error as { name?: string } | null)?.name !== 'RenderingCancelledException') {
            throw error;
          }
        }
      })();
      return { done, cancel: () => cancel() };
    },
    async fields(limit = MAX_FIELDS) {
      const found: FormField[] = [];
      for (let number = 1; number <= doc.numPages && found.length < limit; number++) {
        if (destroyed) break;
        const page = await doc.getPage(number);
        const viewport = page.getViewport({ scale: 1 });
        for (const annotation of await page.getAnnotations()) {
          const field = toFormField(annotation, number - 1, ([x1, y1, x2, y2]) => [
            ...viewport.convertToViewportPoint(x1!, y1!),
            ...viewport.convertToViewportPoint(x2!, y2!)
          ]);
          if (field) found.push(field);
        }
        // A page with more widgets than the limit is cut here, the next ones are not read.
        found.splice(limit);
        page.cleanup();
      }
      return found;
    },
    release(index) {
      if (destroyed) return;
      void doc
        .getPage(index + 1)
        .then((page) => page.cleanup())
        .catch(() => undefined);
    },
    async destroy() {
      destroyed = true;
      await task.destroy();
    }
  };
}
