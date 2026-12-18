/**
 * A sheet written on the pages of its PDF, to be printed (ADR-052): the values are drawn as
 * text and ticks, the form fields of the PDF are removed, and the file the sheet stands on is
 * never touched (a new one is made). The PDF engine is loaded here and nowhere else, when the
 * player exports.
 */
import type { PDFDocument, PDFPage } from '@cantoo/pdf-lib';
import { INK } from '../play/font';
import type { SheetValues } from '../play/types';
import type { TemplateVersion } from '../template/types';
import { marksOf } from './content';
import { ExportError } from './errors';
import { shownSize, textAngle, toUser, type PageBox } from './geometry';
import { layoutText, tickPoints, tickWidth, type Measure } from './layout';

export interface Flattened {
  readonly bytes: Uint8Array;
  /** Zones whose text did not fit and was cut. */
  readonly clipped: number;
  /** Characters the font has no glyph for, written as `?`. */
  readonly unsupported: number;
}

type Fontkit = Parameters<PDFDocument['registerFontkit']>[0];

/** A page may be a point or two off what pdf.js measured: rounding, not another file. */
const TOLERANCE = 1.5;

const rgbOf = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16) / 255,
  parseInt(hex.slice(3, 5), 16) / 255,
  parseInt(hex.slice(5, 7), 16) / 255
];

/** The crop box of a page, kept inside its media box, as pdf.js shows it. */
function boxOf(page: PDFPage): PageBox {
  const media = page.getMediaBox();
  const crop = page.getCropBox();
  const x = Math.max(media.x, crop.x);
  const y = Math.max(media.y, crop.y);
  const right = Math.min(media.x + media.width, crop.x + crop.width);
  const top = Math.min(media.y + media.height, crop.y + crop.height);
  return { x, y, width: right - x, height: top - y, rotation: page.getRotation().angle };
}

/** Removes the widgets of every page and the form that held them; links stay. */
function removeForm(pdf: typeof import('@cantoo/pdf-lib'), doc: PDFDocument) {
  const { PDFArray, PDFDict, PDFName } = pdf;
  for (const page of doc.getPages()) {
    const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
    if (!annots) continue;
    const kept = [];
    for (let index = 0; index < annots.size(); index++) {
      const annot = annots.lookupMaybe(index, PDFDict);
      if (annot?.get(PDFName.of('Subtype'))?.toString() !== '/Widget') kept.push(annots.get(index));
    }
    page.node.set(PDFName.of('Annots'), doc.context.obj(kept));
  }
  doc.catalog.delete(PDFName.of('AcroForm'));
}

/**
 * `source` is the PDF of `version`, `font` the bytes of a TrueType font that has the letters of
 * the values. Rejects with an `ExportError` when the PDF is not the version's or cannot be read.
 */
export async function flattenSheet(
  source: Uint8Array,
  version: TemplateVersion,
  values: SheetValues,
  font: Uint8Array
): Promise<Flattened> {
  const pdf = await import('@cantoo/pdf-lib');
  const fk = (await import('fontkit')) as unknown as { default?: Fontkit } & Fontkit;
  let doc: PDFDocument;
  let pages: PDFPage[];
  try {
    doc = await pdf.PDFDocument.load(source, { updateMetadata: false });
    pages = doc.getPages();
  } catch (error) {
    throw new ExportError(String(error).includes('ncrypted') ? 'encrypted' : 'unreadable');
  }
  const boxes = pages.map(boxOf);
  const fits =
    pages.length === version.pdf.pages.length &&
    boxes.every((box, index) => {
      const size = shownSize(box);
      const expected = version.pdf.pages[index]!;
      return (
        Math.abs(size.width - expected.width) <= TOLERANCE &&
        Math.abs(size.height - expected.height) <= TOLERANCE
      );
    });
  if (!fits) throw new ExportError('mismatch');

  removeForm(pdf, doc);
  doc.registerFontkit(fk.default ?? fk);
  const embedded = await doc.embedFont(font, { subset: true });
  const known = new Set(embedded.getCharacterSet());
  const measure: Measure = (text, size) => embedded.widthOfTextAtSize(text, size);
  const [r, g, b] = rgbOf(INK);
  const ink = pdf.rgb(r, g, b);

  let clipped = 0;
  let unsupported = 0;
  const writable = (text: string) =>
    Array.from(text, (char) => {
      if (known.has(char.codePointAt(0)!)) return char;
      unsupported++;
      return '?';
    }).join('');

  for (const mark of marksOf(version, values)) {
    const page = pages[mark.zone.page];
    const box = boxes[mark.zone.page];
    if (!page || !box) continue;
    if (mark.kind === 'tick') {
      const points = tickPoints(mark.zone.rect).map(([x, y]) => toUser(box, x, y));
      const thickness = tickWidth(mark.zone.rect);
      for (const [index, from] of points.slice(0, -1).entries()) {
        page.drawLine({ start: from, end: points[index + 1]!, thickness, color: ink });
      }
      continue;
    }
    const laid = layoutText(mark.zone, writable(mark.text), measure);
    if (laid.clipped) clipped++;
    for (const line of laid.lines) {
      page.drawText(line.text, {
        ...toUser(box, line.x, line.baseline),
        size: line.size,
        font: embedded,
        color: ink,
        rotate: pdf.degrees(textAngle(box))
      });
    }
  }
  return { bytes: await doc.save(), clipped, unsupported };
}
