import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createPdfEngine, CSS_UNITS, PdfOpenError } from './pdf';
import { makePdf } from './testing/make-pdf';

// The build for older engines runs in Node; the worker then runs in this thread.
const engine = createPdfEngine(async () => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(
    new URL('../../../node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs', import.meta.url)
      .pathname
  ).href;
  return pdfjs as unknown as typeof import('pdfjs-dist');
});

describe('PDF engine', () => {
  it('counts the pages and measures each at 100 %', async () => {
    const doc = await engine.open(
      makePdf([{}, { width: 300, height: 400 }, { width: 300, height: 400, rotate: 90 }])
    );
    expect(doc.pageCount).toBe(3);
    expect(doc.sizes[0]).toEqual({ width: 612 * CSS_UNITS, height: 792 * CSS_UNITS });
    expect(doc.sizes[1]).toEqual({ width: 300 * CSS_UNITS, height: 400 * CSS_UNITS });
    // A rotated page is measured as it is shown.
    expect(doc.sizes[2]).toEqual({ width: 400 * CSS_UNITS, height: 300 * CSS_UNITS });
    await doc.destroy();
  });

  it('leaves the caller its bytes', async () => {
    const bytes = makePdf();
    const copy = bytes.slice();
    await (await engine.open(bytes)).destroy();
    expect(bytes).toEqual(copy);
  });

  it('refuses what is not a PDF', async () => {
    const error = await engine
      .open(new TextEncoder().encode('%PDF-1.4 nothing else'))
      .catch((e) => e);
    expect(error).toBeInstanceOf(PdfOpenError);
    expect(error.reason).toBe('invalid');
  });
});
