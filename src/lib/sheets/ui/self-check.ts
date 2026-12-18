import { invoke } from '@tauri-apps/api/core';
import { rollDice } from '$lib/dice';
import { openCampaignDatabase } from '$lib/storage/campaign';
import { openLibrary } from '$lib/storage/library';
import { tauriSheets } from '$lib/storage/tauri';
import { KINDS } from '$lib/trash/kinds';
import { createTrash } from '$lib/trash/trash';
import { fingerprint } from '../fingerprint';
import { decodePicked } from '../picked';
import { createSheetLibrary } from '../play/library';
import { SHEET_KIND } from '../play/store';
import { VersionLockedError } from '../template/errors';
import { createTemplateLibrary } from '../template/library';
import { createTemplateStore, TEMPLATE_KIND } from '../template/store';
import { importFields } from '../acroform/import';
import { compile, computeValues } from '../formula/compile';
import { parseRoll, resolveRoll } from '../roll/template';
import { parseVersion } from '../template/parse';
import { planUpgrade, undoValues } from '../upgrade/plan';
import { flattenSheet } from '../export/flatten';
import { PackError, packOf, readPack, writePack } from '../pack/pack';
import { createHistoryLibrary } from '../history/library';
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

  await runFormSelfCheck();
  await runTemplateSelfCheck(made);
}

/** The form fields of a PDF read by the real pdf.js worker, and made zones of. */
async function runFormSelfCheck(): Promise<void> {
  const fail = (what: string): never => {
    throw new Error(`sheets self-check (form): ${what}`);
  };
  const made = makePdf([
    {
      fields: [
        { type: 'Tx', name: 'Name', rect: [50, 700, 250, 720], tooltip: 'Nom du personnage' },
        { type: 'Btn', name: 'Inspired', rect: [300, 700, 312, 712] },
        { type: 'Btn', name: 'Pick', rect: [300, 650, 312, 662], flags: 32768 }
      ]
    },
    {
      width: 300,
      height: 400,
      rotate: 90,
      fields: [{ type: 'Tx', name: 'Turned', rect: [10, 20, 60, 40] }]
    }
  ]);
  const doc = await pdfEngine.open(made);
  try {
    const fields = await doc.fields();
    if (fields.map((field) => field.type).join() !== 'text,checkbox,radio,text') {
      fail(`fields read: ${JSON.stringify(fields)}`);
    }
    const pages = doc.sizes.map((size) => ({
      width: size.width * 0.75,
      height: size.height * 0.75
    }));
    let count = 0;
    const imported = importFields(
      { zones: [], variables: [] },
      fields,
      pages,
      () => `smoke-${++count}`
    );
    if (imported.report.imported !== 3 || imported.report.unsupported !== 1) {
      fail(`import: ${JSON.stringify(imported.report)}`);
    }
    if (
      imported.doc.variables.map((variable) => variable.name).join() !==
      'nom_du_personnage,inspired,turned'
    ) {
      fail(`variables: ${JSON.stringify(imported.doc.variables)}`);
    }
    const [name] = imported.doc.zones;
    if (name?.rect.x !== 50 || name.rect.y !== 72 || name.rect.width !== 200) {
      fail(`rectangle: ${JSON.stringify(name?.rect)}`);
    }
    // What was made is a template version the library would keep.
    parseVersion({
      format: 1,
      number: 1,
      createdAt: '2026-12-18T12:00:00.000Z',
      note: '',
      pdf: { file: 'smoke', hash: 'a'.repeat(64), size: made.byteLength, name: 'form.pdf', pages },
      zones: imported.doc.zones,
      variables: imported.doc.variables
    });
  } finally {
    await doc.destroy();
  }
}

const same = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * The template library on the real native side: the copy of the PDF in the data folder, the
 * rows in the real library database, and the trash that erases the copy for good.
 */
async function runTemplateSelfCheck(made: Uint8Array): Promise<void> {
  const fail = (what: string): never => {
    throw new Error(`sheets self-check (templates): ${what}`);
  };
  const store = createTemplateStore(openLibrary);
  const library = createTemplateLibrary({
    store,
    fingerprint,
    files: {
      keep: tauriSheets.keep,
      read: async (file) => {
        const picked = decodePicked(await tauriSheets.read(file));
        if (!picked) throw new Error('empty message');
        return picked.bytes;
      },
      erase: tauriSheets.erase
    }
  });

  const template = await library.create('Smoke – feuille', {
    name: 'smoke.pdf',
    bytes: made,
    hash: await fingerprint(made),
    size: made.byteLength,
    pages: [{ width: 612, height: 792 }]
  });
  const pdf = template.versions[0]!.pdf;
  const stored = await store.find(template.id);
  if (JSON.stringify(stored) !== JSON.stringify(template)) fail('the row is not what was saved');
  if (!same(await library.read(pdf), made)) fail('the copy is not the file');

  // The zones drawn in the editor are kept in the real database, and read back as they were.
  const zone = {
    id: 'smoke-zone',
    page: 0,
    rect: { x: 40.5, y: 50, width: 120, height: 24 },
    kind: 'text' as const,
    variable: 'smoke-variable',
    label: 'Nom',
    align: 'center' as const,
    fontSize: 11,
    locked: true
  };
  const variable = { id: 'smoke-variable', name: 'nom', label: 'Nom', type: 'text' as const };
  const edited = await library.saveContent(template.id, 1, {
    zones: [zone],
    variables: [variable]
  });
  const reread = await store.find(template.id);
  if (JSON.stringify(reread) !== JSON.stringify(edited)) fail('the edited zones were not kept');
  if (JSON.stringify(reread?.versions[0]?.zones) !== JSON.stringify([zone])) {
    fail('the zones did not come back as they were');
  }
  const outside = { ...zone, id: 'smoke-outside', rect: { ...zone.rect, x: 5000 } };
  const refusedZone = await library
    .saveContent(template.id, 1, { zones: [outside], variables: [variable] })
    .then(
      () => 'kept',
      () => 'refused'
    );
  if (refusedZone !== 'refused') fail('a zone off its page was kept');
  if ((await store.find(template.id))?.versions[0]?.zones.length !== 1) {
    fail('a refused edit changed the stored version');
  }

  // Formulas, a counter and a gauge are kept in the real database as they are, a formula that
  // depends on itself is refused, and the real page works the formulas out.
  const number = (id: string, name: string, formula?: string) => ({
    id,
    name,
    label: '',
    type: 'number' as const,
    ...(formula === undefined ? {} : { formula })
  });
  const calculated = [
    variable,
    number('smoke-str', 'force'),
    number('smoke-mod', 'mod_force', 'floor((force - 10) / 2)'),
    number('smoke-hpmax', 'pv_max', '8 + mod_force * 2'),
    number('smoke-hp', 'pv')
  ];
  const gauge = {
    ...zone,
    id: 'smoke-gauge',
    kind: 'gauge' as const,
    variable: 'smoke-hp',
    max: 'smoke-hpmax',
    step: 2,
    locked: false
  };
  const kept = await library.saveContent(template.id, 1, {
    zones: [zone, gauge],
    variables: calculated
  });
  const reread2 = await store.find(template.id);
  if (JSON.stringify(reread2) !== JSON.stringify(kept)) fail('the formulas were not kept');
  if (JSON.stringify(reread2?.versions[0]?.variables) !== JSON.stringify(calculated)) {
    fail('the formulas did not come back as they were');
  }
  if (reread2?.versions[0]?.zones[1]?.max !== 'smoke-hpmax') fail('the gauge lost its maximum');
  const worked = compile(reread2!.versions[0]!.variables);
  if (!worked.ok) return fail(`the formulas did not compile (${worked.issue.code})`);
  const results = computeValues(worked.compiled, { 'smoke-str': 16 });
  if (results.get('smoke-mod') !== 3 || results.get('smoke-hpmax') !== 14) {
    fail(`the formulas gave ${[...results].join()}`);
  }
  const cyclic = await library
    .saveContent(template.id, 1, {
      zones: [zone],
      variables: [variable, number('smoke-a', 'a', 'b'), number('smoke-b', 'b', 'a')]
    })
    .then(
      () => 'kept',
      () => 'refused'
    );
  if (cyclic !== 'refused') fail('formulas that read each other were kept');
  if (
    JSON.stringify((await store.find(template.id))?.versions[0]?.variables) !==
    JSON.stringify(calculated)
  ) {
    fail('a refused formula changed the stored version');
  }

  // A roll zone is kept as it is, its dice come out of the real page's numbers, and a roll that
  // reads a name no variable has is refused.
  const rolling = {
    ...zone,
    id: 'smoke-roll',
    kind: 'roll' as const,
    variable: null,
    locked: false
  };
  const rollZone = { ...rolling, roll: '1d20 + {mod_force}' };
  const withRoll = await library.saveContent(template.id, 1, {
    zones: [zone, gauge, rollZone],
    variables: calculated
  });
  const reread3 = await store.find(template.id);
  if (JSON.stringify(reread3) !== JSON.stringify(withRoll)) fail('the roll zone was not kept');
  if (JSON.stringify(reread3?.versions[0]?.zones[2]) !== JSON.stringify(rollZone)) {
    fail('the roll zone did not come back as it was');
  }
  const parsedRoll = parseRoll(rollZone.roll);
  const notation = parsedRoll.ok
    ? resolveRoll(parsedRoll.parts, (name) => results.get(worked.compiled.byName.get(name)!.id))
    : undefined;
  if (notation !== '1d20 + 3') return fail(`the roll came out as ${notation}`);
  const total = rollDice(notation).total;
  if (!(total >= 4 && total <= 23)) fail(`the roll gave ${total}`);
  const badRoll = await library
    .saveContent(template.id, 1, {
      zones: [zone, gauge, { ...rollZone, roll: '1d20 + {mana}' }],
      variables: calculated
    })
    .then(
      () => 'kept',
      () => 'refused'
    );
  if (badRoll !== 'refused') fail('a roll reading an unknown name was kept');
  if (JSON.stringify(await store.find(template.id)) !== JSON.stringify(withRoll)) {
    fail('a refused roll changed the stored version');
  }

  // Never over a copy that exists, and never what is not a PDF.
  const refusals = await Promise.all([
    tauriSheets.keep(pdf.file, made).then(() => 'kept', String),
    tauriSheets.keep('not-a-pdf', new TextEncoder().encode('hello')).then(() => 'kept', String),
    tauriSheets.read('../escape').then(
      () => 'read',
      () => 'refused'
    )
  ]);
  if (refusals[0] === 'kept') fail('a copy was overwritten');
  if (refusals[1] !== 'notPdf') fail(`a text file was not refused (${refusals[1]})`);
  if (refusals[2] !== 'refused') fail('a name outside the folder was read');

  // A pack: written, read back, and made into a template from the very PDF in the real library
  // (the copy is made by the native side); another file is refused and keeps nothing.
  const packed = packOf((await store.find(template.id))!);
  const pack = readPack(writePack(packed));
  if (JSON.stringify(pack) !== JSON.stringify(packed)) fail('the pack did not read back');
  if (JSON.stringify(pack).includes(pdf.file)) fail('the pack names the copy of the PDF');
  const source = {
    name: 'other-name.pdf',
    bytes: made,
    hash: await fingerprint(made),
    size: made.byteLength,
    pages: pdf.pages
  };
  const fromPack = await library.createFromPack(pack, source);
  const packedPdf = fromPack.versions[0]!.pdf;
  if (packedPdf.file === pdf.file) fail('the pack reused the copy of another template');
  if (!same(await library.read(packedPdf), made)) fail('the copy of the pack is not the file');
  if (JSON.stringify(fromPack.versions[0]!.zones) !== JSON.stringify(pack.zones)) {
    fail('the zones of the pack were not kept');
  }
  const refusedPack = await library.createFromPack(pack, { ...source, hash: 'b'.repeat(64) }).then(
    () => 'made',
    (error: unknown) => (error instanceof PackError ? error.code : String(error))
  );
  if (refusedPack !== 'hash') fail(`a PDF with another fingerprint was taken (${refusedPack})`);
  const packTrash = createTrash(openLibrary, KINDS);
  await packTrash.purge(
    await packTrash.move({ kind: TEMPLATE_KIND, label: fromPack.name, payload: fromPack })
  );

  await runSheetSelfCheck(library, store, template.id, variable.id, made);

  // To the trash: the row goes, the copy stays; made permanent, the copy goes too.
  const current = (await store.find(template.id))!;
  const trash = createTrash(openLibrary, KINDS);
  const entry = await trash.move({ kind: TEMPLATE_KIND, label: template.name, payload: current });
  if (await store.find(template.id)) fail('the template stayed in the library');
  if (!same(await library.read(pdf), made)) fail('the copy went before the deletion was final');
  await trash.restore(entry);
  if (!(await store.find(template.id))) fail('the template did not come back');
  const second = await trash.move({ kind: TEMPLATE_KIND, label: template.name, payload: current });
  await trash.purge(second);
  const gone = await library.read(pdf).then(
    () => 'read',
    (error: unknown) => String(error)
  );
  if (!gone.includes('missing')) fail(`the copy was not erased (${gone})`);
  if ((await trash.list()).some((item) => item.id === second)) fail('the trash kept the entry');
}

/**
 * A sheet on a template, in the real database of a campaign: the values typed come back as they
 * were, the version they stand on is no longer edited (a new one is made on the same PDF), and
 * the sheet goes to the trash of the campaign and comes back.
 */
async function runSheetSelfCheck(
  library: ReturnType<typeof createTemplateLibrary>,
  store: ReturnType<typeof createTemplateStore>,
  templateId: string,
  variableId: string,
  made: Uint8Array
): Promise<void> {
  const fail = (what: string): never => {
    throw new Error(`sheets self-check (sheets): ${what}`);
  };
  const campaign = 'smoke-test';
  const sheets = createSheetLibrary({
    database: openCampaignDatabase,
    lock: (id, number) => store.lockVersion(id, number)
  });
  const sheet = await sheets.create(campaign, 'Élodie – fiche', { templateId, version: 1 });
  const values = { [variableId]: 'Élodie, é ✓', 'smoke-hp': 12.5, 'smoke-box': true };
  await sheets.saveValues(campaign, sheet.id, values);
  const reread = await sheets.find(campaign, sheet.id);
  if (!reread) return fail('the sheet was not kept');
  if (JSON.stringify(reread.values) !== JSON.stringify(values))
    fail('the values did not come back');
  if (reread.templateId !== templateId || reread.templateVersion !== 1) {
    fail('the sheet lost the version it stands on');
  }

  const refused = await library.saveContent(templateId, 1, { zones: [], variables: [] }).then(
    () => undefined,
    (error: unknown) => error
  );
  if (!(refused instanceof VersionLockedError)) fail('a version a sheet stands on was changed');
  const { template, added } = await library.editable(templateId);
  const [first, second] = template.versions;
  if (!added || template.versions.length !== 2 || second?.pdf.file !== first?.pdf.file) {
    fail('no new version on the same PDF was made');
  }
  if (!same(await library.read(second!.pdf), made))
    fail('the PDF of the new version is not the file');
  if ((await library.editable(templateId)).added) fail('a second new version was made');

  const trash = createTrash(() => openCampaignDatabase(campaign), KINDS);
  const entry = await trash.move({ kind: SHEET_KIND, label: reread.name, payload: reread });
  if (await sheets.find(campaign, sheet.id)) fail('the sheet stayed in the campaign');
  await trash.restore(entry);
  if (JSON.stringify((await sheets.find(campaign, sheet.id))?.values) !== JSON.stringify(values)) {
    fail('the sheet did not come back with its values');
  }

  // Moving the sheet to the new version: what goes along is written in the real database in
  // one step, the move is refused from a version the sheet is no longer on, and it goes back.
  const target = { ...second!, variables: second!.variables.filter((v) => v.id !== 'smoke-hp') };
  const plan = planUpgrade(values, first!, target);
  if (plan.removed.find((item) => item.variable.id === 'smoke-hp')?.value !== 12.5) {
    fail('the removed variable and what it held were not reported');
  }
  if (plan.dropped.map((item) => item.id).join() !== 'smoke-box') fail('a stray value was kept');
  if (plan.values[variableId] !== values[variableId]) fail('a value did not go along');
  await sheets.move(campaign, sheet.id, 1, { version: 2, values: plan.values });
  const moved = await sheets.find(campaign, sheet.id);
  if (!moved || moved.templateVersion !== 2) return fail('the sheet is not on the new version');
  if (JSON.stringify(moved.values) !== JSON.stringify(plan.values)) fail('the moved values differ');
  if (!(await store.isLocked(templateId, 2))) fail('the new version was not locked');
  const stale = await sheets.move(campaign, sheet.id, 1, { version: 2, values: {} }).then(
    () => 'moved',
    () => 'refused'
  );
  if (stale !== 'refused') fail('a move from a version the sheet had left was made');
  const back = undoValues(values, moved.values, plan.carried);
  await sheets.move(campaign, sheet.id, 2, { version: 1, values: back });
  const undone = await sheets.find(campaign, sheet.id);
  const sorted = (v: object | undefined) => JSON.stringify(Object.entries(v ?? {}).sort());
  if (undone?.templateVersion !== 1 || sorted(undone.values) !== sorted(values)) {
    fail('the move was not undone');
  }

  // The history: a copy is taken in the real database, the move above kept one of its own
  // when asked to, a restore keeps what the sheet held, and the trash carries the history.
  const history = createHistoryLibrary({ database: openCampaignDatabase });
  const point = await history.take(campaign, sheet.id, 'Avant le donjon é');
  if (point.label !== 'Avant le donjon é') fail('the point lost its name');
  await sheets.move(campaign, sheet.id, 1, { version: 2, values: plan.values }, 'upgrade');
  const kept = await history.list(campaign, sheet.id);
  if (kept.map((item) => item.origin).join() !== 'upgrade,manual') fail('the copies are wrong');
  await sheets.move(campaign, sheet.id, 2, { version: 1, values: back });
  await history.restore(campaign, sheet.id, 1, point.values);
  const restored = await history.list(campaign, sheet.id);
  if (restored[0]?.origin !== 'restore') fail('a restore kept no copy of what the sheet held');
  const entryWithHistory = await createTrash(() => openCampaignDatabase(campaign), KINDS).move({
    kind: SHEET_KIND,
    label: 'x',
    payload: { ...(await sheets.find(campaign, sheet.id)), history: restored }
  });
  if ((await history.list(campaign, sheet.id)).length !== 0) fail('the history stayed behind');
  await createTrash(() => openCampaignDatabase(campaign), KINDS).restore(entryWithHistory);
  if ((await history.list(campaign, sheet.id)).length !== restored.length) {
    fail('the history did not come back with the sheet');
  }

  // The flat export, in the real engine: the font is served by the application, the values are
  // written, the form fields of the PDF are gone, and the file the sheet stands on is not touched.
  const response = await fetch('/fonts/NotoSans-Regular.ttf');
  if (!response.ok) fail(`the font is not served (${response.status})`);
  const font = new Uint8Array(await response.arrayBuffer());
  const copy = made.slice();
  const flatVersion = {
    ...first!,
    pdf: {
      ...first!.pdf,
      pages: [
        { width: 612, height: 792 },
        { width: 400, height: 300 },
        { width: 612, height: 792 }
      ]
    },
    zones: first!.zones.slice(0, 1),
    variables: first!.variables
  };
  const flat = await flattenSheet(made, flatVersion, { [variableId]: 'Élodie, é ✓ œ' }, font);
  if (!same(made, copy)) fail('the source PDF was changed by the export');
  if (flat.bytes.length < made.length || flat.bytes.length > 400_000) {
    fail(`the exported PDF is ${flat.bytes.length} bytes`);
  }
  const opened = await pdfEngine.open(flat.bytes);
  try {
    if (opened.pageCount !== 3) fail('the exported PDF lost pages');
    if ((await opened.fields()).length !== 0) fail('form fields stayed in the exported PDF');
  } finally {
    await opened.destroy();
  }
}
