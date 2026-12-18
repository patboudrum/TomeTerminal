import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { PDFDocument, PDFName, PDFArray, PDFDict } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { makePdf, type MadePage } from '../testing/make-pdf';
import { TEMPLATE_FORMAT, type TemplateVersion, type Variable, type Zone } from '../template/types';
import { ExportError } from './errors';
import { flattenSheet } from './flatten';

const FONT = new Uint8Array(
  readFileSync(new URL('../../../../static/fonts/NotoSans-Regular.ttf', import.meta.url))
);

async function pdfjs() {
  const lib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  lib.GlobalWorkerOptions.workerSrc = pathToFileURL(
    new URL('../../../../node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs', import.meta.url)
      .pathname
  ).href;
  return lib;
}

/** What is written, and where its baseline starts on the page as shown (points, y down). */
async function written(bytes: Uint8Array) {
  const lib = await pdfjs();
  const task = lib.getDocument({ data: bytes.slice(), useSystemFonts: false, verbosity: 0 });
  const doc = await task.promise;
  const found: { page: number; text: string; x: number; y: number; widgets: number }[] = [];
  for (let number = 1; number <= doc.numPages; number++) {
    const page = await doc.getPage(number);
    const viewport = page.getViewport({ scale: 1 });
    const widgets = (await page.getAnnotations()).filter((a) => a.subtype === 'Widget').length;
    for (const item of (await page.getTextContent()).items) {
      if (!('str' in item) || !item.str || item.str.startsWith('Page ')) continue;
      const [, , , , x, y] = lib.Util.transform(viewport.transform, item.transform);
      found.push({ page: number - 1, text: item.str, x: x!, y: y!, widgets });
    }
  }
  const ticks = [];
  for (let number = 1; number <= doc.numPages; number++) {
    const list = await (await doc.getPage(number)).getOperatorList();
    ticks.push(list.fnArray.filter((fn) => fn === lib.OPS.constructPath).length);
  }
  await task.destroy();
  return { found, strokes: ticks };
}

const variables: Variable[] = [
  { id: 'name', name: 'name', label: 'Name', type: 'text' },
  { id: 'brave', name: 'brave', label: 'Brave', type: 'boolean' }
];

const zone = (over: Partial<Zone> = {}): Zone => ({
  id: 'z',
  page: 0,
  rect: { x: 50, y: 100, width: 200, height: 20 },
  kind: 'text',
  variable: 'name',
  label: '',
  align: 'left',
  fontSize: 10,
  locked: false,
  ...over
});

const version = (pages: { width: number; height: number }[], zones: Zone[]): TemplateVersion => ({
  format: TEMPLATE_FORMAT,
  number: 1,
  createdAt: '2026-12-19T00:00:00.000Z',
  note: '',
  pdf: { file: 'f', hash: 'h', size: 1, name: 'a.pdf', pages },
  zones,
  variables
});

const LETTER = { width: 612, height: 792 };

describe('flattening a sheet', () => {
  it('writes the values where the zones are, accents included, on every turn of the page', async () => {
    const shown = {
      0: LETTER,
      90: { width: 792, height: 612 },
      180: LETTER,
      270: { width: 792, height: 612 }
    };
    for (const rotate of [0, 90, 180, 270] as const) {
      const source = makePdf([{ rotate }]);
      const out = await flattenSheet(
        source,
        version([shown[rotate]], [zone()]),
        { name: 'Élodie œ’«»' },
        FONT
      );
      const { found } = await written(out.bytes);
      expect(found, `rotated ${rotate}`).toHaveLength(1);
      expect(found[0]!.text).toBe('Élodie œ’«»');
      // A point in from the left, the baseline a little under the middle of the zone.
      expect(found[0]!.x).toBeCloseTo(51, 0);
      expect(found[0]!.y).toBeCloseTo(113.5, 0);
    }
  });

  it('keeps to the crop box the page is shown with', async () => {
    const doc = await PDFDocument.load(makePdf([{ rotate: 90 }]));
    doc.getPage(0).setCropBox(100, 50, 400, 300);
    const source = await doc.save();
    // Shown on its side: 300 wide, 400 tall.
    const out = await flattenSheet(
      source,
      version(
        [{ width: 300, height: 400 }],
        [zone({ rect: { x: 10, y: 20, width: 100, height: 20 } })]
      ),
      { name: 'Crop' },
      FONT
    );
    const { found } = await written(out.bytes);
    expect(found[0]!.x).toBeCloseTo(11, 0);
    expect(found[0]!.y).toBeCloseTo(33.5, 0);
  });

  it('keeps a crop box inside the media box', async () => {
    const doc = await PDFDocument.load(makePdf([{ width: 200, height: 200 }]));
    doc.getPage(0).setCropBox(-50, -50, 500, 500);
    const source = await doc.save();
    const out = await flattenSheet(
      source,
      version(
        [{ width: 200, height: 200 }],
        [zone({ rect: { x: 10, y: 20, width: 100, height: 20 } })]
      ),
      { name: 'Wide' },
      FONT
    );
    expect((await written(out.bytes)).found[0]!.y).toBeCloseTo(33.5, 0);
  });

  it('removes the form fields and keeps the links, and leaves the source as it was', async () => {
    const pages: MadePage[] = [
      {
        fields: [{ type: 'Tx', name: 'a', rect: [50, 600, 200, 620] }],
        links: [[10, 10, 50, 30]]
      }
    ];
    const source = makePdf(pages);
    const copy = source.slice();
    const out = await flattenSheet(source, version([LETTER], [zone()]), { name: 'x' }, FONT);
    expect(source).toEqual(copy);
    const doc = await PDFDocument.load(out.bytes);
    expect(doc.catalog.has(PDFName.of('AcroForm'))).toBe(false);
    const annots = doc.getPage(0).node.lookup(PDFName.of('Annots'), PDFArray);
    const subtypes = Array.from({ length: annots.size() }, (_, index) =>
      annots.lookup(index, PDFDict).get(PDFName.of('Subtype'))?.toString()
    );
    expect(subtypes).toEqual(['/Link']);
    expect((await written(out.bytes)).found[0]!.widgets).toBe(0);
  });

  it('handles a page without annotations and several pages', async () => {
    const source = makePdf([{}, {}]);
    const out = await flattenSheet(
      source,
      version([LETTER, LETTER], [zone({ page: 1 })]),
      { name: 'Second' },
      FONT
    );
    const { found } = await written(out.bytes);
    expect(found.map((item) => [item.page, item.text])).toEqual([[1, 'Second']]);
  });

  it('draws a tick for a box that is ticked and none otherwise', async () => {
    const box = zone({
      id: 'b',
      kind: 'checkbox',
      variable: 'brave',
      rect: { x: 10, y: 10, width: 12, height: 12 }
    });
    const source = makePdf([{}]);
    const on = await flattenSheet(source, version([LETTER], [box]), { brave: true }, FONT);
    const off = await flattenSheet(source, version([LETTER], [box]), {}, FONT);
    const drawn = (await written(on.bytes)).strokes[0]! - (await written(off.bytes)).strokes[0]!;
    expect(drawn).toBeGreaterThan(0);
  });

  it('draws a tick on a turned page', async () => {
    const box = zone({
      kind: 'checkbox',
      variable: 'brave',
      rect: { x: 10, y: 10, width: 12, height: 12 }
    });
    const out = await flattenSheet(
      makePdf([{ rotate: 90 }]),
      version([{ width: 792, height: 612 }], [box]),
      { brave: true },
      FONT
    );
    expect((await written(out.bytes)).strokes[0]).toBeGreaterThan(
      (await written(makePdf([{ rotate: 90 }]))).strokes[0]!
    );
  });

  it('says how many texts were cut and how many letters the font does not have', async () => {
    const zones = [
      zone({ id: 'a', rect: { x: 10, y: 10, width: 30, height: 12 } }),
      zone({ id: 'b', variable: 'name', rect: { x: 10, y: 50, width: 100, height: 12 } })
    ];
    const out = await flattenSheet(
      makePdf([{}]),
      version([LETTER], zones),
      { name: `${'long text '.repeat(10)}漢字` },
      FONT
    );
    expect(out.clipped).toBe(2);
    expect(out.unsupported).toBe(4);
    const clean = await flattenSheet(
      makePdf([{}]),
      version([LETTER], [zone()]),
      { name: 'ok' },
      FONT
    );
    expect(clean).toMatchObject({ clipped: 0, unsupported: 0 });
  });

  it('ignores a zone on a page the PDF does not have', async () => {
    const out = await flattenSheet(
      makePdf([{}]),
      version([LETTER], [zone({ page: 4 })]),
      { name: 'x' },
      FONT
    );
    expect((await written(out.bytes)).found).toEqual([]);
  });

  it('refuses a PDF that is not the version’s', async () => {
    const reason = async (source: Uint8Array, shown = [LETTER]) =>
      flattenSheet(source, version(shown, [zone()]), { name: 'x' }, FONT).then(
        () => 'exported',
        (error: unknown) => (error instanceof ExportError ? error.reason : String(error))
      );
    expect(await reason(makePdf([{}, {}]))).toBe('mismatch');
    expect(await reason(makePdf([{ width: 300, height: 400 }]))).toBe('mismatch');
    expect(await reason(makePdf([{ width: 612.5, height: 792 }]))).toBe('exported');
    expect(await reason(new TextEncoder().encode('%PDF-1.4 nothing'))).toBe('unreadable');
    const text = new TextDecoder().decode(makePdf([{}]));
    const encrypted = new TextEncoder().encode(
      text.replace('/Root 1 0 R', '/Root 1 0 R /Encrypt 1 0 R')
    );
    expect(['encrypted', 'unreadable']).toContain(await reason(encrypted));
  });
});
