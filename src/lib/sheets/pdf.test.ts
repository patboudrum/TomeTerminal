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

  describe('form fields', () => {
    it('reads the widgets of every page, on the pages as shown', async () => {
      const doc = await engine.open(
        makePdf([
          {
            fields: [
              {
                type: 'Tx',
                name: 'Name',
                rect: [50, 700, 250, 720],
                tooltip: 'Character name',
                align: 1,
                fontSize: 12
              },
              { type: 'Tx', name: 'Notes', rect: [50, 500, 250, 600], flags: 4096 },
              { type: 'Btn', name: 'Inspired', rect: [300, 700, 312, 712], flags: 0 },
              { type: 'Btn', name: 'Pick', rect: [300, 650, 312, 662], flags: 32768 },
              { type: 'Ch', name: 'Race', rect: [300, 600, 400, 620], flags: 131072 },
              { type: 'Tx', name: 'Secret', rect: [50, 400, 100, 420], annotationFlags: 2 }
            ]
          },
          // Turned a quarter: the widget is on the page as it is shown, not as it is stored.
          {
            width: 300,
            height: 400,
            rotate: 90,
            fields: [{ type: 'Tx', name: 'Turned', rect: [10, 20, 60, 40] }]
          },
          {}
        ])
      );
      const fields = await doc.fields();
      expect(fields.map((field) => [field.page, field.name, field.type])).toEqual([
        [0, 'Name', 'text'],
        [0, 'Notes', 'multiline'],
        [0, 'Inspired', 'checkbox'],
        [0, 'Pick', 'radio'],
        [0, 'Race', 'choice'],
        [0, 'Secret', 'text'],
        [1, 'Turned', 'text']
      ]);
      const [name, notes, , , , secret, turned] = fields;
      // PDF y goes up from the bottom of a 792 pt page; the page as shown goes down from the top.
      expect(name).toMatchObject({
        rect: { x: 50, y: 72, width: 200, height: 20 },
        label: 'Character name',
        align: 'center',
        fontSize: 12,
        hidden: false
      });
      expect(notes!.rect).toEqual({ x: 50, y: 192, width: 200, height: 100 });
      expect(secret!.hidden).toBe(true);
      // Quarter turn clockwise: (x, y) of a 300 x 400 page becomes (y, x) of a 400 x 300 one.
      expect(turned!.rect).toEqual({ x: 20, y: 10, width: 20, height: 50 });
      await doc.destroy();
    });

    it('ignores annotations that are not fields, and stops at the limit', async () => {
      const field = (name: string) => ({
        type: 'Tx' as const,
        name,
        rect: [10, 10, 50, 30] as const
      });
      const doc = await engine.open(
        makePdf([
          { links: [[0, 0, 20, 20]], fields: [field('A'), field('B'), field('C')] },
          { fields: [field('D')] }
        ])
      );
      expect((await doc.fields()).map((one) => one.name)).toEqual(['A', 'B', 'C', 'D']);
      // The page that crosses the limit is cut, and the next one is not read.
      expect((await doc.fields(2)).map((one) => one.name)).toEqual(['A', 'B']);
      await doc.destroy();
    });

    it('finds none in a PDF without a form', async () => {
      const doc = await engine.open(makePdf([{}, {}]));
      expect(await doc.fields()).toEqual([]);
      await doc.destroy();
    });

    it('stops reading once the document is gone', async () => {
      const doc = await engine.open(
        makePdf([{ fields: [{ type: 'Tx', name: 'A', rect: [0, 0, 20, 20] }] }])
      );
      await doc.destroy();
      expect(await doc.fields()).toEqual([]);
    });
  });
});
