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

function mountZones(wrap: HTMLElement, zones: Zone[], rp: { scale: number; h: number }): HTMLInputElement[] {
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
  return inputs;
}

async function runCase(name: string, fontBytes: ArrayBuffer, keep = false) {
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
  const inputs = mountZones(wrap, zones, rp);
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

  if (!keep) { await sleep(600); r.snapshot = await invoke('snapshot', { name: `shot-${name}` }); }
  return r;
}

const CASES = ['dnd5e-2014', 'cpr', 'dnd2024'];
const kbdLines: string[] = [];
function kbdLog(line: string) {
  kbdLines.push(line); if (kbdLines.length > 16) kbdLines.shift();
  const out = document.querySelector('#kbdout'); if (!out) return;
  const ta = document.querySelector<HTMLTextAreaElement>('#kbdin');
  const cps = [...(ta?.value ?? '')].filter((c) => c.codePointAt(0)! > 127).map((c) => `${c}=U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`);
  out.textContent = `Caractères non-ASCII dans la zone de test : ${cps.join('  ') || '(aucun)'}\n\nDerniers événements (le plus récent en bas) :\n${kbdLines.join('\n')}`;
}
function watchKeys(el: HTMLElement, who: string) {
  el.addEventListener('keydown', (e) => { const k = e as KeyboardEvent; kbdLog(`[${who}] keydown key=${JSON.stringify(k.key)} code=${k.code} composing=${k.isComposing}`); }, true);
  el.addEventListener('compositionstart', () => kbdLog(`[${who}] compositionstart`), true);
  el.addEventListener('compositionupdate', (e) => kbdLog(`[${who}] compositionupdate data=${JSON.stringify((e as CompositionEvent).data)}`), true);
  el.addEventListener('compositionend', (e) => kbdLog(`[${who}] compositionend data=${JSON.stringify((e as CompositionEvent).data)}`), true);
  el.addEventListener('input', (e) => { const i = e as InputEvent; kbdLog(`[${who}] input type=${i.inputType} data=${JSON.stringify(i.data)}`); }, true);
}

/** Interactive mode: real keyboard typing in zones (all AcroForm widgets of page 1 imported), export on demand, keyboard diagnostics. */
async function interactive(fontBytes: ArrayBuffer, selftest: boolean) {
  const bar = $('#bar'); bar.innerHTML = '';
  const status = document.createElement('span'); status.style.marginLeft = '12px';
  let cur: { name: string; bytes: Uint8Array; zones: Zone[]; hasForm: boolean; task: pdfjs.PDFDocumentLoadingTask } | null = null;
  let exportedTask: pdfjs.PDFDocumentLoadingTask | null = null;
  const stage = $('#stage');
  const btn = (label: string, fn: () => unknown) => { const b = document.createElement('button'); b.textContent = label; b.className = 'tb'; b.onclick = () => void fn(); bar.appendChild(b); return b; };
  const lead = document.createElement('b'); lead.textContent = 'Mode interactif : '; bar.appendChild(lead);

  const panel = document.createElement('div'); panel.id = 'kbd';
  panel.innerHTML = '<h3>Test clavier — tape ici (é è ê à ù ç œ ’ « » et touches mortes : ^ puis e, ` puis a, ¨ puis u, Compose…)</h3><textarea id="kbdin" rows="2" spellcheck="false"></textarea><pre id="kbdout"></pre>';
  document.body.insertBefore(panel, $('#log'));
  $('#log').style.display = 'none';
  stage.style.maxHeight = 'calc(100vh - 295px)'; stage.style.overflow = 'auto'; // sheets scroll; the keyboard panel stays visible
  watchKeys($('#kbdin'), 'test');
  kbdLog('(en attente de saisie)');

  async function load(name: string) {
    status.textContent = `Chargement de ${name}…`;
    void exportedTask?.destroy(); exportedTask = null; void cur?.task.destroy(); // release memory of the previous document
    const bytes = new Uint8Array(await invoke<ArrayBuffer>('read_fixture', { name }));
    const task = pdfjs.getDocument({ data: bytes.slice() });
    const doc = await task.promise;
    const page = await doc.getPage(1);
    const anns = (await page.getAnnotations()).filter((a: any) => a.subtype === 'Widget' && !a.readOnly);
    const zones: Zone[] = anns.length
      ? anns.filter((a: any) => a.checkBox || a.fieldType === 'Tx').map((a: any): Zone => ({ kind: a.checkBox ? 'check' : 'text', rect: a.rect.slice(0, 4), value: a.checkBox ? false : '', label: a.fieldName }))
      : structuredClone(MANUAL);
    stage.innerHTML = '';
    const left = document.createElement('div'); left.className = 'pane'; left.innerHTML = `<h3>${name} — page 1 : ${zones.length} zones (${anns.length ? 'importées depuis AcroForm' : 'manuelles, aucun champ dans ce PDF'}) — clique et tape</h3>`;
    const wrap = document.createElement('div'); wrap.className = 'wrap'; left.appendChild(wrap); stage.appendChild(left);
    const rp = await renderPage(page, 600); wrap.appendChild(rp.canvas);
    const inputs = mountZones(wrap, zones, rp);
    watchKeys(wrap, 'zone');
    const right = document.createElement('div'); right.className = 'pane'; right.id = 'rightpane';
    right.innerHTML = '<h3>PDF exporté — clique « Exporter ▸ » après avoir tapé</h3>'; stage.appendChild(right);
    cur = { name, bytes, zones, hasForm: anns.length > 0, task };
    status.textContent = `${name} prêt (${zones.length} zones, rendu ${rp.ms} ms)`;
    return inputs;
  }

  async function exportNow() {
    if (!cur) return {};
    const filled = cur.zones.filter((z) => (z.kind === 'check' ? z.value === true : String(z.value).trim() !== ''));
    const t = performance.now();
    const out = await exportPdf(cur.bytes, filled, cur.hasForm, fontBytes);
    const ms = Math.round(performance.now() - t);
    const path = await invoke<string>('save_out', out, { headers: { 'x-name': `${cur.name}-interactive-export.pdf` } });
    void exportedTask?.destroy();
    exportedTask = pdfjs.getDocument({ data: out.slice() });
    const p = await (await exportedTask.promise).getPage(1);
    const widgetsLeft = (await p.getAnnotations()).filter((a: any) => a.subtype === 'Widget').length;
    const pane = $('#rightpane'); pane.innerHTML = `<h3>PDF exporté : ${filled.length} valeur(s) incrustée(s), ${ms} ms, widgets restants : ${widgetsLeft}</h3>`;
    const w = document.createElement('div'); w.className = 'wrap'; pane.appendChild(w); w.appendChild((await renderPage(p, 600)).canvas);
    status.textContent = `Exporté → ${path}`;
    return { filled: filled.length, ms, widgetsLeft, path };
  }

  for (const n of CASES) btn(n, () => load(n));
  btn('Exporter ▸', exportNow);
  bar.appendChild(status);
  await load(CASES[0]!);

  if (selftest) { // scripted run of the same code paths (no real keyboard): used to verify this mode
    const results: Record<string, unknown> = {};
    for (const n of CASES) {
      const inputs = await load(n);
      const texts = inputs.filter((i) => i.type === 'text').slice(0, 3);
      texts.forEach((el, i) => { el.value = ['Élodie Gagné — œuvre ’ç', '16', 'Ça va'][i]!; el.dispatchEvent(new Event('input', { bubbles: true })); });
      inputs.find((i) => i.type === 'checkbox')?.click();
      results[n] = { zones: inputs.length, ...(await exportNow()) };
      if (n === CASES[0]) { // deterministic layout check (no screenshot: they would capture the whole desktop)
        await sleep(300);
        const r = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
        results.layout = { innerHeight, innerWidth, kbdTop: Math.round(r('#kbd').top), kbdBottom: Math.round(r('#kbd').bottom), textareaVisible: r('#kbdin').bottom <= innerHeight && r('#kbdin').top >= 0,
          stageBottom: Math.round(r('#stage').bottom), stageScrolls: $('#stage').scrollHeight > $('#stage').clientHeight };
      }
    }
    report.selftest = results;
  }
}

(async () => {
  if (await invoke('dialog_mode')) { $('#bar').textContent = 'Test portail fichiers…'; await sleep(800); await openDialog({ title: 'spike portal test', filters: [{ name: 'PDF', extensions: ['pdf'] }] }); return; }
  const keep = await invoke<string>('keep_mode'); // '' | '1' | 'selftest'
  let fontBytes!: ArrayBuffer;
  try {
    fontBytes = await (await fetch(fontUrl)).arrayBuffer();
    if (keep !== 'selftest') {
      $('#bar').textContent = 'Spike en cours…';
      report.env = await invoke('env_info');
      report.webview = { ua: navigator.userAgent, dpr: devicePixelRatio, screen: `${screen.width}x${screen.height}`,
        darkScheme: matchMedia('(prefers-color-scheme: dark)').matches, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
        csp_worker_ok: typeof Worker !== 'undefined', crypto_random: crypto.getRandomValues(new Uint32Array(1))[0] > -1 };
      for (const name of CASES) {
        try { report.cases[name] = await runCase(name, fontBytes, !!keep); log(name, JSON.stringify(report.cases[name])); }
        catch (e: any) { report.cases[name] = { error: String(e?.stack ?? e) }; log(name, 'FAILED', e); }
      }
      // (b) detachable window
      try {
        const w = new WebviewWindow('detached', { url: 'index.html?detached', title: 'Détachée', width: 500, height: 300 });
        await new Promise<void>((res, rej) => { w.once('tauri://created', () => res()); w.once('tauri://error', (e) => rej(e)); setTimeout(() => rej('timeout'), 8000); });
        await sleep(1200);
        report.detached_window = { created: true, ...(keep ? {} : { snapshot: await invoke('snapshot', { name: 'shot-detached' }) }) };
        await w.close();
      } catch (e) { report.detached_window = { created: false, error: String(e) }; }
      // (c) keychain + AI providers
      report.keyring = await invoke('keyring_roundtrip');
      report.ollama = await invoke('ollama_probe');
      report.openrouter = await invoke('openrouter_probe');
      $('#bar').textContent = 'Spike terminé';
    }
  } catch (e: any) { report.fatal = String(e?.stack ?? e); }
  await invoke('write_report', { content: JSON.stringify(report, null, 2) });
  if (keep && !report.fatal) {
    try { await interactive(fontBytes, keep === 'selftest'); }
    catch (e: any) { report.interactive_error = String(e?.stack ?? e); log('interactive FAILED', e); }
    await invoke('write_report', { content: JSON.stringify(report, null, 2) }); // refreshed (selftest results)
  }
  if (keep !== '1') await invoke('exit_app'); // "1" = stay open for manual testing
})();
