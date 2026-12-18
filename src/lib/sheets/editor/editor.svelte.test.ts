import { describe, expect, it, vi } from 'vitest';
import type { FormField } from '../acroform/read';
import { newZone, type EditorDoc } from './doc';
import { createEditor } from './editor.svelte';

const pages = [
  { width: 200, height: 100 },
  { width: 100, height: 50 }
];
const OPTIONS = { magnet: false, threshold: 4 };
const MAGNET = { magnet: true, threshold: 4 };

function setup(
  zones: EditorDoc['zones'] = [],
  save = async () => true,
  fields: () => Promise<readonly FormField[]> = async () => []
) {
  let count = 0;
  const saved = vi.fn(save);
  const editor = createEditor({ zones, variables: [] }, pages, {
    newId: () => `id${++count}`,
    save: saved,
    fields
  });
  return { editor, saved };
}

const a = newZone('a', 0, { x: 10, y: 10, width: 40, height: 20 }, 'text');
const b = newZone('b', 0, { x: 100, y: 10, width: 40, height: 20 }, 'text');
const c = { ...newZone('c', 0, { x: 10, y: 60, width: 40, height: 20 }, 'text'), locked: true };
const onOtherPage = newZone('d', 1, { x: 10, y: 10, width: 20, height: 20 }, 'text');

const ids = (editor: ReturnType<typeof setup>['editor']) => editor.doc.zones.map((zone) => zone.id);

describe('drawing', () => {
  it('makes a zone of the chosen kind and selects it, as one step', () => {
    const { editor } = setup();
    editor.kind = 'number';
    expect(editor.kind).toBe('number');
    expect(editor.dragPage).toBeUndefined();
    editor.beginDraw(0, { x: 20, y: 20 });
    expect(editor.dragging).toBe(true);
    expect(editor.dragPage).toBe(0);
    editor.dragBy(60, 30, OPTIONS);
    expect(editor.preview?.drawn).toEqual({ x: 20, y: 20, width: 60, height: 30 });
    editor.endDrag();
    expect(editor.dragging).toBe(false);
    expect(editor.preview).toBeUndefined();
    expect(editor.doc.zones).toEqual([
      { ...newZone('id1', 0, { x: 20, y: 20, width: 60, height: 30 }, 'number') }
    ]);
    expect([...editor.selection]).toEqual(['id1']);
    expect(editor.dirty).toBe(true);
    editor.undo();
    expect(editor.doc.zones).toEqual([]);
    expect([...editor.selection]).toEqual([]);
  });

  it('makes nothing of a click', () => {
    const { editor } = setup([a]);
    editor.press('a', false);
    editor.beginDraw(0, { x: 150, y: 80 });
    expect([...editor.selection]).toEqual([]);
    editor.dragBy(1, 1, OPTIONS);
    editor.endDrag();
    expect(ids(editor)).toEqual(['a']);
    expect(editor.dirty).toBe(false);
  });

  it('makes nothing when the pointer did not move at all', () => {
    const { editor } = setup();
    editor.beginDraw(0, { x: 1, y: 1 });
    editor.endDrag();
    expect(editor.doc.zones).toEqual([]);
  });

  it('is drawn to the zones of the page when the magnet is on', () => {
    const { editor } = setup([b]);
    editor.beginDraw(0, { x: 20, y: 40 });
    editor.dragBy(77, 20, MAGNET);
    expect(editor.preview?.drawn?.width).toBe(80);
    expect(editor.preview?.guides).toContainEqual({ axis: 'x', at: 100 });
  });
});

describe('moving', () => {
  it('moves the zone, and with it the others selected on its page, as one step', () => {
    const { editor } = setup([a, b, onOtherPage]);
    editor.press('a', false);
    editor.press('b', true);
    editor.beginMove('a');
    editor.dragBy(5, 7, OPTIONS);
    editor.endDrag();
    expect(editor.doc.zones[0]!.rect).toMatchObject({ x: 15, y: 17 });
    expect(editor.doc.zones[1]!.rect).toMatchObject({ x: 105, y: 17 });
    expect(editor.doc.zones[2]).toBe(onOtherPage);
    editor.undo();
    expect(editor.doc.zones[0]!.rect).toMatchObject({ x: 10, y: 10 });
    editor.redo();
    expect(editor.doc.zones[0]!.rect).toMatchObject({ x: 15, y: 17 });
  });

  it('leaves out of the move what is locked, and does not move a locked zone', () => {
    const { editor } = setup([a, c]);
    editor.press('a', false);
    editor.press('c', true);
    editor.beginMove('a');
    editor.dragBy(5, 5, OPTIONS);
    editor.endDrag();
    expect(editor.doc.zones[0]!.rect).toMatchObject({ x: 15, y: 15 });
    expect(editor.doc.zones[1]!.rect).toEqual(c.rect);
    editor.beginMove('c');
    expect(editor.dragging).toBe(false);
    editor.beginMove('nobody');
    expect(editor.dragging).toBe(false);
  });

  it('is drawn to the other zones, not to itself', () => {
    const { editor } = setup([a, b]);
    editor.press('a', false);
    editor.beginMove('a');
    editor.dragBy(47, 0, MAGNET);
    expect(editor.preview?.rects.get('a')?.x).toBe(60);
    expect(editor.preview?.guides).toContainEqual({ axis: 'x', at: 100 });
  });

  it('makes no step of a press that moved nothing', () => {
    const { editor } = setup([a]);
    editor.press('a', false);
    editor.beginMove('a');
    editor.endDrag();
    editor.beginMove('a');
    editor.dragBy(0, 0, OPTIONS);
    editor.endDrag();
    expect(editor.canUndo).toBe(false);
  });

  it('can be given up', () => {
    const { editor } = setup([a]);
    editor.press('a', false);
    editor.beginMove('a');
    editor.dragBy(30, 30, OPTIONS);
    editor.cancelDrag();
    expect(editor.dragging).toBe(false);
    editor.endDrag();
    expect(editor.doc.zones[0]).toBe(a);
  });

  it('ignores a drag that was never begun', () => {
    const { editor } = setup([a]);
    editor.dragBy(5, 5, OPTIONS);
    expect(editor.preview).toBeUndefined();
  });
});

describe('resizing', () => {
  it('moves the sides held, as one step', () => {
    const { editor } = setup([a, b]);
    editor.beginResize('a', 'se');
    editor.dragBy(20, 10, OPTIONS);
    editor.endDrag();
    expect(editor.doc.zones[0]!.rect).toEqual({ x: 10, y: 10, width: 60, height: 30 });
    expect(editor.canUndo).toBe(true);
  });

  it('is drawn to the other zones', () => {
    const { editor } = setup([a, b]);
    editor.beginResize('a', 'e');
    editor.dragBy(47, 0, MAGNET);
    expect(editor.preview?.rects.get('a')).toMatchObject({ width: 90 });
  });

  it('cannot hold a locked zone, nor one that is not there', () => {
    const { editor } = setup([c]);
    editor.beginResize('c', 'e');
    editor.beginResize('nobody', 'e');
    expect(editor.dragging).toBe(false);
  });
});

describe('selection', () => {
  it('selects a zone, and keeps a selection that a drag is to move', () => {
    const { editor } = setup([a, b, onOtherPage]);
    editor.press('a', false);
    expect([...editor.selection]).toEqual(['a']);
    editor.press('b', true);
    expect([...editor.selection].sort()).toEqual(['a', 'b']);
    editor.press('a', false);
    expect([...editor.selection].sort()).toEqual(['a', 'b']);
    editor.press('b', true);
    expect([...editor.selection]).toEqual(['a']);
    editor.press('nobody', false);
    editor.press('nobody', true);
    expect([...editor.selection]).toEqual(['a']);
  });

  it('keeps a selection on one page', () => {
    const { editor } = setup([a, b, onOtherPage]);
    editor.press('a', false);
    editor.press('d', true);
    expect([...editor.selection]).toEqual(['d']);
  });

  it('selects a page, and clears', () => {
    const { editor } = setup([a, b, onOtherPage]);
    editor.selectPage(0);
    expect([...editor.selection]).toEqual(['a', 'b']);
    editor.clearSelection();
    expect(editor.selection.size).toBe(0);
    editor.clearSelection();
    expect(editor.selection.size).toBe(0);
  });

  it('forgets a zone that is gone', () => {
    const { editor } = setup([a, b]);
    editor.selectPage(0);
    editor.patch('a', { label: 'x' });
    expect(editor.selection.size).toBe(2);
    editor.press('b', true);
    editor.remove();
    expect(ids(editor)).toEqual(['b']);
    expect([...editor.selection]).toEqual([]);
  });
});

describe('changes', () => {
  it('nudges what is selected, one step for a run of nudges', () => {
    const { editor } = setup([a, c]);
    editor.selectPage(0);
    editor.nudge(1, 0);
    editor.nudge(1, 0);
    editor.nudge(0, 10);
    expect(editor.doc.zones[0]!.rect).toMatchObject({ x: 12, y: 20 });
    expect(editor.doc.zones[1]!.rect).toEqual(c.rect);
    editor.undo();
    expect(editor.doc.zones[0]!.rect).toMatchObject({ x: 10, y: 10 });
    expect(editor.canUndo).toBe(false);
    editor.nudge(-100, 0);
    expect(editor.doc.zones[0]!.rect).toMatchObject({ x: 0, y: 10 });
    editor.nudge(-100, 0);
    editor.undo();
    expect(editor.doc.zones[0]!.rect).toMatchObject({ x: 10, y: 10 });
  });

  it('puts a zone at a typed place, on its page, unless it is locked', () => {
    const { editor } = setup([a, c]);
    editor.place('a', { x: 190, y: 5, width: 30, height: 10 });
    expect(editor.doc.zones[0]!.rect).toEqual({ x: 170, y: 5, width: 30, height: 10 });
    editor.place('c', { x: 0, y: 0, width: 30, height: 10 });
    editor.place('nobody', { x: 0, y: 0, width: 30, height: 10 });
    expect(editor.doc.zones[1]).toBe(c);
  });

  it('does not delete a locked zone', () => {
    const { editor } = setup([a, c]);
    editor.selectPage(0);
    editor.remove();
    expect(ids(editor)).toEqual(['c']);
  });

  it('locks and unlocks', () => {
    const { editor } = setup([a, b]);
    editor.selectPage(0);
    editor.toggleLock();
    expect(editor.doc.zones.every((zone) => zone.locked)).toBe(true);
    editor.toggleLock();
    expect(editor.doc.zones.some((zone) => zone.locked)).toBe(false);
  });

  it('describes a zone, its kind and its variable', () => {
    const { editor } = setup([a]);
    editor.patch('a', { label: 'Nom', align: 'right' });
    editor.newVariable('a');
    expect(editor.doc.variables).toEqual([{ id: 'id1', name: 'nom', label: 'Nom', type: 'text' }]);
    expect(editor.doc.zones[0]!.variable).toBe('id1');
    editor.setKind('a', 'number');
    expect(editor.doc.zones[0]).toMatchObject({ kind: 'number', variable: null });
    editor.link('a', 'id1');
    expect(editor.doc.zones[0]!.variable).toBe('id1');
    editor.patchVariable('id1', { name: 'prenom' });
    expect(editor.doc.variables[0]!.name).toBe('prenom');
    editor.removeVariable('id1');
    expect(editor.doc.variables).toEqual([]);
    expect(editor.doc.zones[0]!.variable).toBeNull();
    editor.newVariable('nobody');
    expect(editor.doc.variables).toEqual([]);
  });
});

describe('copies', () => {
  it('copies zones to another page and selects the copies', () => {
    const { editor } = setup([a, c, onOtherPage]);
    expect(editor.canPaste).toBe(false);
    editor.paste(1);
    expect(editor.doc.zones).toHaveLength(3);
    editor.copy();
    expect(editor.canPaste).toBe(false);
    editor.selectPage(0);
    editor.copy();
    expect(editor.canPaste).toBe(true);
    editor.paste(1);
    expect(editor.doc.zones).toHaveLength(5);
    expect([...editor.selection]).toEqual(['id1', 'id2']);
    expect(editor.doc.zones.slice(3).map((zone) => zone.page)).toEqual([1, 1]);
    expect(editor.doc.zones[4]!.locked).toBe(false);
    editor.paste(7);
    expect(editor.doc.zones).toHaveLength(5);
  });

  it('keeps what it copied after the zones are changed', () => {
    const { editor } = setup([a]);
    editor.selectPage(0);
    editor.copy();
    editor.nudge(20, 0);
    editor.paste(0);
    expect(editor.doc.zones[0]!.rect).toMatchObject({ x: 30, y: 10 });
    expect(editor.doc.zones[1]!.rect).toMatchObject({ x: 10, y: 10 });
  });
});

describe('history', () => {
  it('undoes and redoes, and gives up a drag in progress', () => {
    const { editor } = setup([a]);
    expect(editor.canUndo || editor.canRedo).toBe(false);
    editor.patch('a', { label: 'x' });
    expect(editor.canUndo).toBe(true);
    editor.beginDraw(0, { x: 0, y: 0 });
    editor.undo();
    expect(editor.dragging).toBe(false);
    expect(editor.doc.zones[0]).toBe(a);
    expect(editor.canRedo).toBe(true);
    editor.beginDraw(0, { x: 0, y: 0 });
    editor.redo();
    expect(editor.dragging).toBe(false);
    expect(editor.doc.zones[0]!.label).toBe('x');
    editor.redo();
    editor.undo();
    editor.undo();
    expect(editor.doc.zones[0]).toBe(a);
  });

  it('is clean again once what was saved is back', () => {
    const { editor } = setup([a]);
    editor.patch('a', { label: 'x' });
    expect(editor.dirty).toBe(true);
    editor.undo();
    expect(editor.dirty).toBe(false);
  });
});

describe('saving', () => {
  it('writes the document and is clean afterwards', async () => {
    const { editor, saved } = setup([a]);
    editor.patch('a', { label: 'x' });
    expect(await editor.save()).toBe(true);
    expect(saved).toHaveBeenCalledWith(editor.doc);
    expect(editor.dirty).toBe(false);
    expect(editor.status).toBe('idle');
  });

  it('stays dirty and says so when the write fails, whether it says no or throws', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const no = setup([a], async () => false);
    no.editor.patch('a', { label: 'x' });
    expect(await no.editor.save()).toBe(false);
    expect(no.editor.dirty).toBe(true);
    expect(no.editor.status).toBe('failed');
    const boom = setup([a], async () => {
      throw new Error('disk');
    });
    boom.editor.patch('a', { label: 'x' });
    expect(await boom.editor.save()).toBe(false);
    expect(boom.editor.status).toBe('failed');
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it('does not write twice at once, and what changed meanwhile stays to be saved', async () => {
    let release: (ok: boolean) => void = () => undefined;
    const { editor, saved } = setup(
      [a],
      () => new Promise<boolean>((resolve) => (release = resolve))
    );
    editor.patch('a', { label: 'x' });
    const first = editor.save();
    expect(editor.status).toBe('saving');
    expect(editor.save()).toBe(first);
    editor.patch('a', { label: 'y' });
    release(true);
    await first;
    expect(saved).toHaveBeenCalledTimes(1);
    expect(editor.dirty).toBe(true);
    expect(editor.pages).toBe(pages);
  });

  it('can be switched to the magnet', () => {
    const { editor } = setup();
    expect(editor.magnet).toBe(true);
    editor.magnet = false;
    expect(editor.magnet).toBe(false);
  });
});

describe('importing form fields', () => {
  const field = (over: Partial<FormField> = {}): FormField => ({
    name: 'Name',
    page: 0,
    rect: { x: 20, y: 20, width: 60, height: 12 },
    type: 'text',
    label: '',
    align: 'left',
    fontSize: null,
    hidden: false,
    ...over
  });

  it('adds the zones and their variables as one step, and selects them', async () => {
    const { editor } = setup(
      [a],
      async () => true,
      async () => [field(), field({ name: 'Class', rect: { x: 20, y: 40, width: 60, height: 12 } })]
    );
    const before = editor.doc;
    const run = editor.importFields();
    expect(editor.importing).toBe(true);
    expect(editor.outcome).toBeUndefined();
    await run;
    expect(editor.importing).toBe(false);
    expect(editor.doc.zones).toHaveLength(3);
    expect(editor.doc.variables.map((variable) => variable.name)).toEqual(['name', 'class']);
    expect([...editor.selection]).toHaveLength(2);
    expect(editor.dirty).toBe(true);
    const outcome = editor.outcome;
    expect(outcome?.status === 'done' && outcome.report.imported).toBe(2);
    editor.undo();
    expect(editor.doc).toBe(before);
  });

  it('says so when the PDF has no form, and changes nothing', async () => {
    const { editor } = setup([a]);
    await editor.importFields();
    expect(editor.outcome).toEqual({ status: 'none' });
    expect(editor.dirty).toBe(false);
  });

  it('reports what it left out, and adds no step when nothing was added', async () => {
    const covered = field({ rect: a.rect });
    const { editor } = setup(
      [a],
      async () => true,
      async () => [covered]
    );
    await editor.importFields();
    expect(editor.dirty).toBe(false);
    expect(editor.canUndo).toBe(false);
    const outcome = editor.outcome;
    expect(outcome?.status === 'done' && outcome.report.existing).toBe(1);
  });

  it('survives a PDF that cannot be read', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { editor } = setup(
      [],
      async () => true,
      async () => {
        throw new Error('broken');
      }
    );
    await editor.importFields();
    expect(editor.outcome).toEqual({ status: 'failed' });
    expect(editor.importing).toBe(false);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it('does not read twice at once, and forgets the last outcome when it starts again', async () => {
    let release!: () => void;
    const read = vi.fn(
      () => new Promise<readonly FormField[]>((resolve) => (release = () => resolve([field()])))
    );
    const { editor } = setup([], async () => true, read);
    const first = editor.importFields();
    await editor.importFields();
    expect(read).toHaveBeenCalledTimes(1);
    release();
    await first;
    expect(editor.outcome?.status).toBe('done');
    const again = editor.importFields();
    expect(editor.outcome).toBeUndefined();
    release();
    await again;
    // The field is a zone now: the second import adds nothing.
    const outcome = editor.outcome;
    expect(outcome?.status === 'done' && outcome.report.existing).toBe(1);
    expect(editor.doc.zones).toHaveLength(1);
  });
});

describe('formulas and widgets', () => {
  it('makes a calculated variable, gives it a formula, and undoes each step', () => {
    const { editor } = setup([a]);
    editor.newCalculation('Calcul');
    expect(editor.doc.variables).toEqual([
      { id: 'id1', name: 'calcul', label: 'Calcul', type: 'number', formula: '0' }
    ]);
    editor.setFormula('id1', '2 * 3');
    expect(editor.doc.variables[0]!.formula).toBe('2 * 3');
    editor.setFormula('id1', 'unknown_name');
    expect(editor.doc.variables[0]!.formula).toBe('2 * 3');
    editor.setFormula('id1', null);
    expect('formula' in editor.doc.variables[0]!).toBe(false);
    editor.undo();
    expect(editor.doc.variables[0]!.formula).toBe('2 * 3');
  });

  it('sets the step and the maximum of a gauge', () => {
    const gauge = newZone('g', 0, { x: 10, y: 10, width: 60, height: 20 }, 'gauge');
    const { editor } = setup([gauge]);
    editor.newCalculation('Maximum');
    editor.setMax('g', 'id1');
    editor.setStep('g', 5);
    expect(editor.doc.zones[0]).toMatchObject({ max: 'id1', step: 5 });
    editor.setMax('g', null);
    editor.setStep('g', null);
    expect('max' in editor.doc.zones[0]!).toBe(false);
    expect('step' in editor.doc.zones[0]!).toBe(false);
  });

  it('sets what a roll zone rolls, and refuses a notation that is wrong', () => {
    const roll = newZone('r', 0, { x: 10, y: 10, width: 60, height: 20 }, 'roll');
    const { editor } = setup([roll]);
    editor.setRoll('r', '2d6 + 1');
    expect(editor.doc.zones[0]!.roll).toBe('2d6 + 1');
    editor.setRoll('r', 'banana');
    expect(editor.doc.zones[0]!.roll).toBe('2d6 + 1');
    editor.newVariable('r');
    expect(editor.doc.variables).toEqual([]);
  });
});
