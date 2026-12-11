// Throwaway spike (a)+(b)+(c): PDF display, overlay zones, export, window, keychain, AI.
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument, PDFName, PDFArray, PDFDict, rgb } from '@cantoo/pdf-lib';
import * as fk from 'fontkit';
import fontUrl from './assets/NotoSans-Regular.ttf?url';
import { invoke } from '@tauri-apps/api/core';
import { WebviewWindow } from '@tauri-apps/api/webviewWindow';
import { open as openDialog } from '@tauri-apps/plugin-dialog';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
const fontkit: any = (fk as any).default ?? fk;
const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
const logEl = $('#log');
const log = (...a: unknown[]) => { logEl.textContent += a.join(' ') + '\n'; logEl.scrollTop = 1e9; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const report: Record<string, any> = { cases: {} };

type Zone = { kind: 'text' | 'number' | 'check'; rect: [number, number, number, number]; value: string | boolean; label: string };

// --- window mode: a "detached" second window just shows a marker --------------------
if (new URLSearchParams(location.search).has('detached')) {
  document.body.innerHTML = '<h2 style="padding:20px">Fenêtre détachée OK — dés / journal ici</h2>';
  throw new Error('detached-window'); // stop module execution
}

async function renderPage(page: pdfjs.PDFPageProxy, width: number) {
  const base = page.getViewport({ scale: 1 });
  const scale = width / base.width;
  const dpr = window.devicePixelRatio || 1;
  const vp = page.getViewport({ scale: scale * dpr });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(vp.width); canvas.height = Math.floor(vp.height);
  canvas.style.width = `${base.width * scale}px`; canvas.style.height = `${base.height * scale}px`;
  const t = performance.now();
  await page.render({ canvas, viewport: vp } as any).promise;
  return { canvas, scale, h: base.height, ms: Math.round(performance.now() - t) };
}

async function exportPdf(src: Uint8Array, zones: Zone[], strip: boolean, fontBytes: ArrayBuffer) {
  const doc = await PDFDocument.load(src);
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes, { subset: true });
  const page = doc.getPages()[0];
  for (const z of zones) {
    const [x1, y1, x2, y2] = z.rect; const h = y2 - y1;
    if (z.kind === 'check') {
      if (z.value) page.drawText('X', { x: x1 + 1, y: y1 + (h - 9) / 2 + 1, size: 9, font, color: rgb(0.7, 0, 0) });
    } else {
      const size = Math.min(11, Math.max(7, h - 4));
      page.drawText(String(z.value), { x: x1 + 2, y: y1 + (h - size) / 2 + 1.5, size, font, color: rgb(0.1, 0.1, 0.7), maxWidth: x2 - x1 - 4 });
    }
  }
  if (strip) { // remove AcroForm widgets (pdf-lib flatten() fails on some rich-text fields)
    for (const p of doc.getPages()) {
      const annots = p.node.lookup(PDFName.of('Annots'), PDFArray);
      if (!annots) continue;
      const keep = [];
      for (let i = 0; i < annots.size(); i++) {
        const d = annots.lookup(i, PDFDict);
        if (d?.get(PDFName.of('Subtype'))?.toString() !== '/Widget') keep.push(annots.get(i));
      }
      p.node.set(PDFName.of('Annots'), doc.context.obj(keep));
    }
    doc.catalog.delete(PDFName.of('AcroForm'));
  }
  return doc.save();
}

// Fixed manual zones for the form-less sheet (coordinates read off the rendered page).
const MANUAL: Zone[] = [
  { kind: 'text', rect: [40, 700, 330, 718], value: '', label: 'character_name' },
  { kind: 'number', rect: [28, 540, 62, 562], value: '', label: 'str' },
  { kind: 'check', rect: [16, 503, 28, 515], value: false, label: 'save_str_prof' },
];

async function runCase(name: string, fontBytes: ArrayBuffer) {
  const r: Record<string, any> = {};
  const t0 = performance.now();
  const buf: ArrayBuffer = await invoke('read_fixture', { name });
  const bytes = new Uint8Array(buf);
  r.read_ms = Math.round(performance.now() - t0);
  const t1 = performance.now();
  const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  r.open_ms = Math.round(performance.now() - t1);
  r.pages = doc.numPages;
  const page = await doc.getPage(1);
  const anns = (await page.getAnnotations()).filter((a: any) => a.subtype === 'Widget');
  r.widgets_p1 = anns.length;

  // Auto-import AcroForm widgets as starting zones (first text, first small text, first checkbox)
  let zones: Zone[];
  if (anns.length) {
    const txt = anns.filter((a: any) => a.fieldType === 'Tx' && !a.multiLine && !a.readOnly);
    const chk = anns.find((a: any) => a.checkBox);
    const mk = (a: any, kind: Zone['kind'], label: string): Zone => ({ kind, rect: a.rect.slice(0, 4) as any, value: '', label: `${label}:${a.fieldName}` });
    zones = [mk(txt[0], 'text', 'imported'), mk(txt[1], 'number', 'imported')];
    if (chk) zones.push(mk(chk, 'check', 'imported'));
    r.zones_from = 'AcroForm';
  } else { zones = structuredClone(MANUAL); r.zones_from = 'manual'; }

  // Render original + overlay
  const stage = $('#stage'); stage.innerHTML = '';
  const W = 600;
  const left = document.createElement('div'); left.className = 'pane'; left.innerHTML = `<h3>${name} — original + zones (DOM)</h3>`;
  const wrap = document.createElement('div'); wrap.className = 'wrap'; left.appendChild(wrap); stage.appendChild(left);
  const rp = await renderPage(page, W);
  r.render_p1_ms = rp.ms; r.dpr = window.devicePixelRatio;
  wrap.appendChild(rp.canvas);
  const inputs: HTMLInputElement[] = [];
  for (const z of zones) {
    const el = document.createElement('input'); el.className = 'zone';
    el.type = z.kind === 'check' ? 'checkbox' : z.kind === 'number' ? 'number' : 'text';
    el.title = z.label;
    const [x1, y1, x2, y2] = z.rect;
    Object.assign(el.style, { left: `${x1 * rp.scale}px`, top: `${(rp.h - y2) * rp.scale}px`, width: `${(x2 - x1) * rp.scale}px`, height: `${(y2 - y1) * rp.scale}px` });
    el.addEventListener('input', () => { z.value = z.kind === 'check' ? el.checked : el.value; });
    wrap.appendChild(el); inputs.push(el);
  }
  // "Type" values programmatically (real input events) — keyboard-driven typing is not available here
  const sample = ['Élodie Gagné', '16', true];
  inputs.forEach((el, i) => { if (el.type === 'checkbox') el.click(); else { el.focus(); el.value = String(sample[i]); el.dispatchEvent(new Event('input', { bubbles: true })); } });
  r.values_read_back = zones.map((z) => z.value);
  r.dom_zone_count = inputs.length;

  // Export + re-render exported page 1
  const t2 = performance.now();
  const out = await exportPdf(bytes, zones, anns.length > 0, fontBytes);
  r.export_ms = Math.round(performance.now() - t2); r.export_mb = +(out.length / 1e6).toFixed(2);
  await invoke('save_out', out, { headers: { 'x-name': `${name}-export.pdf` } });
  const doc2 = await pdfjs.getDocument({ data: out.slice() }).promise;
  const p2 = await doc2.getPage(1);
  r.export_widgets_left = (await p2.getAnnotations()).filter((a: any) => a.subtype === 'Widget').length;
  const right = document.createElement('div'); right.className = 'pane'; right.innerHTML = `<h3>${name} — PDF exporté (re-rendu pdf.js)</h3>`;
  const w2 = document.createElement('div'); w2.className = 'wrap'; right.appendChild(w2); stage.appendChild(right);
  w2.appendChild((await renderPage(p2, W)).canvas);

  await sleep(600);
  r.snapshot = await invoke('snapshot', { name: `shot-${name}` });
  return r;
}

(async () => {
  if (await invoke('dialog_mode')) { $('#bar').textContent = 'Test portail fichiers…'; await sleep(800); await openDialog({ title: 'spike portal test', filters: [{ name: 'PDF', extensions: ['pdf'] }] }); return; }
  try {
    $('#bar').textContent = 'Spike en cours…';
    report.env = await invoke('env_info');
    report.webview = { ua: navigator.userAgent, dpr: devicePixelRatio, screen: `${screen.width}x${screen.height}`,
      darkScheme: matchMedia('(prefers-color-scheme: dark)').matches, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      csp_worker_ok: typeof Worker !== 'undefined', crypto_random: crypto.getRandomValues(new Uint32Array(1))[0] > -1 };
    const fontBytes = await (await fetch(fontUrl)).arrayBuffer();
    for (const name of ['dnd5e-2014', 'cpr', 'dnd2024']) {
      try { report.cases[name] = await runCase(name, fontBytes); log(name, JSON.stringify(report.cases[name])); }
      catch (e: any) { report.cases[name] = { error: String(e?.stack ?? e) }; log(name, 'FAILED', e); }
    }
    // (b) detachable window
    try {
      const w = new WebviewWindow('detached', { url: 'index.html?detached', title: 'Détachée', width: 500, height: 300 });
      await new Promise<void>((res, rej) => { w.once('tauri://created', () => res()); w.once('tauri://error', (e) => rej(e)); setTimeout(() => rej('timeout'), 8000); });
      await sleep(1200);
      report.detached_window = { created: true, snapshot: await invoke('snapshot', { name: 'shot-detached' }) };
      await w.close();
    } catch (e) { report.detached_window = { created: false, error: String(e) }; }
    // (c) keychain + AI providers
    report.keyring = await invoke('keyring_roundtrip');
    report.ollama = await invoke('ollama_probe');
    report.openrouter = await invoke('openrouter_probe');
    $('#bar').textContent = 'Spike terminé';
  } catch (e: any) { report.fatal = String(e?.stack ?? e); }
  await invoke('write_report', { content: JSON.stringify(report, null, 2) });
  if (!new URLSearchParams(location.search).has('keep')) await invoke('exit_app');
})();
