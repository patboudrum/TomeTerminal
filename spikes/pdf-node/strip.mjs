import { readFileSync, writeFileSync } from 'node:fs';
import { PDFDocument, PDFName, PDFArray, PDFDict } from '@cantoo/pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
for (const n of ['dnd5e-2014', 'cpr']) {
  const doc = await PDFDocument.load(readFileSync(`out/${n}-overlay.pdf`));
  let removed = 0;
  for (const page of doc.getPages()) {
    const annots = page.node.lookup(PDFName.of('Annots'), PDFArray);
    if (!annots) continue;
    const keep = [];
    for (let i = 0; i < annots.size(); i++) {
      const d = annots.lookup(i, PDFDict);
      if (d?.get(PDFName.of('Subtype'))?.toString() === '/Widget') removed++; else keep.push(annots.get(i));
    }
    page.node.set(PDFName.of('Annots'), doc.context.obj(keep));
  }
  doc.catalog.delete(PDFName.of('AcroForm'));
  const out = await doc.save(); writeFileSync(`out/${n}-strip.pdf`, out);
  const r = await pdfjs.getDocument({ data: new Uint8Array(out) }).promise;
  let left = 0; for (let p = 1; p <= r.numPages; p++) left += (await (await r.getPage(p)).getAnnotations()).filter(a => a.subtype === 'Widget').length;
  console.log(n, 'widgets removed:', removed, '| widgets left:', left, '| size MB', (out.length/1e6).toFixed(2));
}
