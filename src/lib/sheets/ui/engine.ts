/** The PDF engine and the file dialog of the desktop application. */
import { invoke } from '@tauri-apps/api/core';
import { base } from '$app/paths';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { t } from '$lib/i18n';
import { createPdfEngine, type PdfAssets } from '../pdf';
import { decodePicked, type PickedPdf } from '../picked';

// Copied from the package by `vite.config.ts`.
const assets: PdfAssets = {
  wasm: `${base}/pdfjs/wasm/`,
  cmaps: `${base}/pdfjs/cmaps/`,
  fonts: `${base}/pdfjs/standard_fonts/`,
  icc: `${base}/pdfjs/iccs/`
};

export const pdfEngine = createPdfEngine(async () => {
  // Loaded when a first sheet is opened: it is the heaviest part of the application.
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  return pdfjs;
}, assets);

/** Rejects with `tooLarge`, `notPdf` or `unreadable`; resolves `undefined` when the dialog is closed. */
export async function pickPdf(): Promise<PickedPdf | undefined> {
  const framed = await invoke<ArrayBuffer>('pick_pdf', {
    title: t('sheets.dialogTitle'),
    filters: [{ name: t('sheets.filter'), extensions: ['pdf'] }]
  });
  return decodePicked(framed);
}
