import { readFileSync } from 'node:fs';
import { PDFDocument } from '@cantoo/pdf-lib';
import * as fk from 'fontkit'; const fontkit = fk.default ?? fk;
for (const [p, sub] of [['/usr/share/fonts/google-noto/NotoSans-Regular.ttf', true], ['/usr/share/fonts/google-noto/NotoSans-Regular.ttf', false], ...process.argv.slice(2).map(f => [f, true])]) {
  try {
    const d = await PDFDocument.create(); d.registerFontkit(fontkit);
    const f = await d.embedFont(readFileSync(p), { subset: sub });
    const pg = d.addPage(); pg.drawText('Élodie Gagné ç œ', { font: f, size: 12 });
    const out = await d.save(); console.log('OK ', p, 'subset=' + sub, out.length);
  } catch (e) { console.log('ERR', p, 'subset=' + sub, e.message); }
}
