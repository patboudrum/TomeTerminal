// Throwaway spike: read AcroForm widgets with pdf.js, export overlay PDF with pdf-lib.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { PDFDocument, rgb, StandardFonts } from '@cantoo/pdf-lib';
import * as fk from 'fontkit'; const fontkit = fk.default ?? fk;

const FIX = new URL('../fixtures/', import.meta.url).pathname;
const OUT = new URL('./out/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const sha = (b) => createHash('sha256').update(b).digest('hex').slice(0, 12);
const font = readFileSync('/usr/share/fonts/google-noto/NotoSans-Regular.ttf');
const TEXT = 'Élodie Gagné — épée, ça, œuvre ’ « »';

// 1x1 red PNG for the image-zone test
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function readFields(bytes) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: false }).promise;
  const res = { pages: doc.numPages, widgets: [], types: {}, withAction: 0 };
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const anns = await page.getAnnotations();
    for (const a of anns) {
      if (a.subtype !== 'Widget') continue;
      const type = a.fieldType + (a.checkBox ? ':check' : a.radioButton ? ':radio' : a.multiLine ? ':multiline' : '');
      res.types[type] = (res.types[type] ?? 0) + 1;
      if (a.actions && Object.keys(a.actions).length) res.withAction++;
      res.widgets.push({ page: p, name: a.fieldName, type, rect: a.rect.map((n) => +n.toFixed(1)) });
    }
  }
  res.text = async (pageNo) => {
    const pg = await doc.getPage(pageNo);
    return (await pg.getTextContent()).items.map((i) => i.str).join(' ');
  };
  return res;
}

async function exportOverlay(srcBytes, name, mode) {
  const t0 = performance.now();
  const doc = await PDFDocument.load(srcBytes);
  doc.registerFontkit(fontkit);
  const f = await doc.embedFont(font, { subset: true });
  const img = await doc.embedPng(PNG);
  const pages = doc.getPages().slice(0, 2);
  const notes = [];
  if (mode === 'flatten') {
    try {
      const form = doc.getForm();
      const fields = form.getFields();
      notes.push(`pdf-lib sees ${fields.length} fields`);
      // try to set a text field and a checkbox, then flatten
      const tf = fields.find((x) => x.constructor.name === 'PDFTextField');
      if (tf) { tf.setText('Élodie'); notes.push(`set text on "${tf.getName()}"`); }
      form.updateFieldAppearances(f);
      form.flatten();
      notes.push('form.flatten() OK');
    } catch (e) {
      notes.push('flatten FAILED: ' + e.message);
    }
  }
  const { width, height } = pages[0].getSize();
  const p = pages[0];
  // text zone (accents), number zone, checkbox zone, image zone, multiline wrap
  p.drawText(TEXT, { x: 40, y: height - 60, size: 11, font: f, color: rgb(0, 0, 0.8) });
  p.drawText('16', { x: 40, y: height - 90, size: 18, font: f, color: rgb(0.8, 0, 0) });
  p.drawRectangle({ x: 80, y: height - 96, width: 12, height: 12, borderWidth: 1, borderColor: rgb(0, 0, 0) });
  p.drawText('X', { x: 82, y: height - 94, size: 10, font: f });
  p.drawImage(img, { x: 120, y: height - 110, width: 30, height: 30 });
  p.drawText('Ligne longue qui doit passer à la ligne automatiquement dans la zone de texte', {
    x: 40, y: height - 130, size: 9, font: f, maxWidth: 150, lineHeight: 11,
  });
  const out = await doc.save();
  const ms = Math.round(performance.now() - t0);
  const file = `${OUT}${name}-${mode}.pdf`;
  writeFileSync(file, out);
  return { file, size: out.length, ms, notes };
}

for (const name of ['dnd5e-2014', 'cpr', 'dnd2024']) {
  const path = `${FIX}${name}.pdf`;
  const src = readFileSync(path);
  const before = sha(src);
  console.log(`\n=== ${name}  (${(src.length / 1e6).toFixed(2)} MB, sha ${before})`);
  const info = await readFields(src);
  console.log(`pdf.js: ${info.pages} pages, ${info.widgets.length} widgets, types`, info.types, `| widgets with JS actions: ${info.withAction}`);
  console.log('  sample:', info.widgets.slice(0, 3).map((w) => `${w.name}@p${w.page}[${w.rect}]`).join(' ; '));

  for (const mode of ['overlay', 'flatten']) {
    try {
      const r = await exportOverlay(src, name, mode);
      const check = await readFields(readFileSync(r.file));
      const txt = await check.text(1);
      const accentsOk = txt.includes('Élodie Gagné') || txt.includes('Gagn');
      console.log(`export[${mode}] ${r.ms} ms, ${(r.size / 1e6).toFixed(2)} MB | reopen OK pages=${check.pages} widgets-left=${check.widgets.length} | accents-in-text-layer=${accentsOk}`, r.notes.join(' | '));
    } catch (e) {
      console.log(`export[${mode}] FAILED:`, e.message);
    }
  }
  console.log('source unchanged:', sha(readFileSync(path)) === before);
}
