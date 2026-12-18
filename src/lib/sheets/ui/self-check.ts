import { invoke } from '@tauri-apps/api/core';
import { fingerprint } from '../fingerprint';
import { decodePicked } from '../picked';
import { makePdf } from '../testing/make-pdf';
import { createViewer } from '../viewer.svelte';
import { pdfEngine } from './engine';

/**
 * Exercises the PDF path in the real application: the binary message of the native side, pdf.js
 * and its worker under the real CSP, a page drawn on a canvas, and the memory given back. Only
 * run by the smoke test, in place of the file dialog.
 */
export async function runSheetsSelfCheck(): Promise<void> {
  const name = 'Élodie – feuille.pdf';
  const made = makePdf([{}, { width: 300, height: 400, rotate: 90 }, { text: 'Page 3' }]);
  const viewer = createViewer({
    engine: pdfEngine,
    fingerprint,
    pick: async () => {
      const framed = await invoke<ArrayBuffer>('smoke_pick_pdf', { name, bytes: [...made] });
      return decodePicked(framed);
    }
  });
  try {
    await viewer.choose();
    const { state } = viewer;
    if (state.status !== 'ready') throw new Error(`sheets self-check: ${JSON.stringify(state)}`);
    if (state.name !== name) throw new Error('sheets self-check: the name did not come back');
    if (state.doc.pageCount !== 3) throw new Error('sheets self-check: wrong page count');
    if (state.size !== made.byteLength) throw new Error('sheets self-check: wrong size');
    if (state.hash !== (await fingerprint(made))) {
      throw new Error('sheets self-check: the file changed on the way');
    }
    // A turned page is measured as shown.
    const turned = state.doc.sizes[1];
    if (!turned || turned.width < turned.height)
      throw new Error('sheets self-check: rotation lost');

    const canvas = document.createElement('canvas');
    const size = state.doc.sizes[0]!;
    await state.doc.render(0, canvas, size, 1).done;
    const pixels = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data;
    if (!pixels) throw new Error('sheets self-check: nothing drawn');
    // White paper, and the blue square at the bottom left of the page.
    const at = (x: number, y: number) => {
      const i = (y * canvas.width + x) * 4;
      return [pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]];
    };
    const paper = at(canvas.width - 2, 2);
    const square = at(
      Math.round(30 * (canvas.width / 612)),
      canvas.height - Math.round(40 * (canvas.width / 612))
    );
    if (paper.join() !== '255,255,255,255') {
      throw new Error(`sheets self-check: paper is ${paper.join()}`);
    }
    if (!(square[0]! < 40 && square[2]! > 200)) {
      throw new Error(`sheets self-check: square is ${square.join()}`);
    }
  } finally {
    await viewer.close();
  }
  if (viewer.state.status !== 'empty') throw new Error('sheets self-check: not freed');

  // Something that is not a PDF is refused with its reason, and nothing stays open.
  const refused = createViewer({
    engine: pdfEngine,
    fingerprint,
    pick: async () => ({ name: 'broken.pdf', bytes: new TextEncoder().encode('%PDF-1.4 broken') })
  });
  await refused.choose();
  if (refused.state.status !== 'failed' || refused.state.reason !== 'invalid') {
    throw new Error('sheets self-check: a broken PDF was not refused');
  }
}
