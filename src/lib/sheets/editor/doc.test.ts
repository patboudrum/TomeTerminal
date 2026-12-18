import { describe, expect, it } from 'vitest';
import { parseVersion } from '../template/parse';
import { version } from '../testing/template';
import {
  PASTE_OFFSET,
  addZone,
  fits,
  isFree,
  linkNewVariable,
  linkVariable,
  newZone,
  nudgeZones,
  pasteZones,
  patchVariable,
  patchZone,
  removeVariable,
  removeZones,
  setKind,
  setRects,
  slug,
  toggleLock,
  uniqueName,
  usesOf,
  variableFor,
  type EditorDoc
} from './doc';

const pages = [
  { width: 200, height: 100 },
  { width: 100, height: 50 }
];
const rect = { x: 10, y: 10, width: 40, height: 20 };

const base = (): EditorDoc => ({
  zones: [
    { ...newZone('z1', 0, rect, 'text'), variable: 'v1', label: 'Nom' },
    { ...newZone('z2', 0, { x: 100, y: 10, width: 20, height: 20 }, 'checkbox'), locked: true }
  ],
  variables: [{ id: 'v1', name: 'nom', label: 'Nom', type: 'text' }]
});

let counter = 0;
const newId = () => `n${++counter}`;

describe('zones', () => {
  it('makes a free, unlinked zone, a checkbox centred', () => {
    expect(newZone('a', 2, rect, 'text')).toEqual({
      id: 'a',
      page: 2,
      rect,
      kind: 'text',
      variable: null,
      label: '',
      align: 'left',
      fontSize: null,
      locked: false
    });
    expect(newZone('a', 0, rect, 'checkbox').align).toBe('center');
    expect(isFree(newZone('a', 0, rect, 'text'))).toBe(true);
  });

  it('adds a zone without touching the document it was given', () => {
    const doc = base();
    const next = addZone(doc, newZone('z3', 1, rect, 'number'));
    expect(next.zones.map((zone) => zone.id)).toEqual(['z1', 'z2', 'z3']);
    expect(doc.zones).toHaveLength(2);
    expect(next.variables).toBe(doc.variables);
  });

  it('describes a zone', () => {
    const doc = base();
    const next = patchZone(doc, 'z1', { label: 'Prénom', align: 'center', fontSize: 12 });
    expect(next.zones[0]).toMatchObject({
      id: 'z1',
      label: 'Prénom',
      align: 'center',
      fontSize: 12
    });
    expect(next.zones[1]).toBe(doc.zones[1]);
  });

  it('is the very same document when a change changes nothing', () => {
    const doc = base();
    expect(setRects(doc, new Map([['z1', rect]]))).toBe(doc);
    expect(nudgeZones(doc, new Set(['z1']), 0, 0, pages)).toBe(doc);
  });

  it('gives rectangles to free zones only', () => {
    const next = setRects(
      base(),
      new Map([
        ['z1', { x: 1, y: 2, width: 3, height: 4 }],
        ['z2', { x: 1, y: 2, width: 3, height: 4 }],
        ['nobody', { x: 0, y: 0, width: 1, height: 1 }]
      ])
    );
    expect(next.zones[0]!.rect).toEqual({ x: 1, y: 2, width: 3, height: 4 });
    expect(next.zones[1]!.rect).toEqual({ x: 100, y: 10, width: 20, height: 20 });
  });

  it('nudges the free ones selected, each within its page', () => {
    const doc = addZone(base(), newZone('z3', 1, { x: 90, y: 40, width: 10, height: 10 }, 'text'));
    const next = nudgeZones(doc, new Set(['z1', 'z2', 'z3']), 5, 5, pages);
    expect(next.zones[0]!.rect).toMatchObject({ x: 15, y: 15 });
    expect(next.zones[1]!.rect).toEqual(doc.zones[1]!.rect);
    expect(next.zones[2]!.rect).toMatchObject({ x: 90, y: 40 });
    expect(nudgeZones(doc, new Set(), 5, 5, pages).zones[0]!.rect).toEqual(rect);
  });

  it('removes what is selected unless it is locked', () => {
    const next = removeZones(base(), new Set(['z1', 'z2']));
    expect(next.zones.map((zone) => zone.id)).toEqual(['z2']);
    expect(removeZones(base(), new Set()).zones).toHaveLength(2);
  });

  it('locks them all, or unlocks them when all were locked', () => {
    const locked = toggleLock(base(), new Set(['z1', 'z2']));
    expect(locked.zones.map((zone) => zone.locked)).toEqual([true, true]);
    const freed = toggleLock(locked, new Set(['z1', 'z2']));
    expect(freed.zones.map((zone) => zone.locked)).toEqual([false, false]);
    expect(toggleLock(base(), new Set(['z2'])).zones.map((zone) => zone.locked)).toEqual([
      false,
      false
    ]);
  });
});

describe('kind', () => {
  it('keeps the variable when it still holds what the zone takes', () => {
    expect(setKind(base(), 'z1', 'multiline').zones[0]).toMatchObject({
      kind: 'multiline',
      variable: 'v1'
    });
  });

  it('lets go of it when it does not', () => {
    expect(setKind(base(), 'z1', 'number').zones[0]).toMatchObject({
      kind: 'number',
      variable: null
    });
    const free = setKind(base(), 'z2', 'text');
    expect(free.zones[1]).toMatchObject({ kind: 'text', variable: null });
  });
});

describe('paste', () => {
  it('puts copies where they were on another page, free, with their variable', () => {
    counter = 0;
    const doc = base();
    const { doc: next, ids } = pasteZones(doc, [doc.zones[1]!, doc.zones[0]!], 1, pages[1]!, newId);
    expect(ids).toEqual(['n1', 'n2']);
    expect(next.zones).toHaveLength(4);
    expect(next.zones[2]).toMatchObject({ id: 'n1', page: 1, kind: 'checkbox', locked: false });
    expect(next.zones[3]).toMatchObject({ id: 'n2', page: 1, variable: 'v1', rect });
    expect(next.zones[3]!.rect).toEqual(rect);
  });

  it('steps aside, again and again, from a zone already just there', () => {
    counter = 0;
    let doc = base();
    for (let n = 1; n <= 3; n++) {
      doc = pasteZones(doc, [base().zones[0]!], 0, pages[0]!, newId).doc;
      expect(doc.zones.at(-1)!.rect).toMatchObject({
        x: 10 + n * PASTE_OFFSET,
        y: 10 + n * PASTE_OFFSET
      });
    }
  });

  it('keeps a copy on the page of a smaller one', () => {
    const doc = addZone(
      base(),
      newZone('big', 0, { x: 150, y: 70, width: 50, height: 30 }, 'text')
    );
    const { doc: next } = pasteZones(doc, [doc.zones[2]!], 1, pages[1]!, newId);
    expect(fits(next, pages)).toBe(true);
    expect(next.zones[3]!.rect).toEqual({ x: 50, y: 20, width: 50, height: 30 });
  });

  it('stops stepping aside at the corner of the page', () => {
    const full = { x: 0, y: 0, width: 200, height: 100 };
    const doc = addZone(base(), newZone('all', 0, full, 'text'));
    const { doc: next } = pasteZones(doc, [doc.zones[2]!], 0, pages[0]!, newId);
    expect(next.zones[3]!.rect).toEqual(full);
  });
});

describe('fits', () => {
  it('tells whether every zone is on its page', () => {
    expect(fits(base(), pages)).toBe(true);
    expect(
      fits(addZone(base(), newZone('z', 1, { x: 90, y: 0, width: 50, height: 10 }, 'text')), pages)
    ).toBe(false);
    expect(fits(addZone(base(), newZone('z', 5, rect, 'text')), pages)).toBe(false);
  });
});

describe('names', () => {
  it.each([
    ['Points de vie', 'points_de_vie'],
    ['  Éducation (%) ', 'education'],
    ['3 dés', 'v_3_des'],
    ['***', 'text'],
    ['', 'text'],
    ['a'.repeat(50), 'a'.repeat(30)],
    [`${'b'.repeat(29)} c`, 'b'.repeat(29)]
  ])('turns %j into %j', (label, expected) => {
    expect(slug(label, 'text')).toBe(expected);
  });

  it('makes a name unique', () => {
    const doc: EditorDoc = {
      zones: [],
      variables: ['pv', 'pv_2'].map((name) => ({ id: name, name, label: '', type: 'number' }))
    };
    expect(uniqueName('force', doc)).toBe('force');
    expect(uniqueName('pv', doc)).toBe('pv_3');
  });

  it('only ever makes valid names', () => {
    const doc = base();
    const zone = { ...doc.zones[0]!, label: 'é'.repeat(80) };
    const made = variableFor({ ...doc, variables: [] }, zone, 'x');
    expect(made.name).toMatch(/^[a-z][a-z0-9_]{0,39}$/);
  });
});

describe('variables', () => {
  it('makes one for a zone, of the type it takes, named after its label', () => {
    const doc = base();
    const zone = { ...doc.zones[1]!, label: 'Inspiré' };
    expect(variableFor(doc, zone, 'v2')).toEqual({
      id: 'v2',
      name: 'inspire',
      label: 'Inspiré',
      type: 'boolean'
    });
    expect(variableFor(doc, doc.zones[0]!, 'v3').name).toBe('nom_2');
    expect(variableFor(doc, doc.zones[1]!, 'v4').name).toBe('checkbox');
  });

  it('adds it and links the zone', () => {
    const doc = base();
    const next = linkNewVariable(doc, 'z2', { id: 'v2', name: 'x', label: '', type: 'boolean' });
    expect(next.variables).toHaveLength(2);
    expect(next.zones[1]!.variable).toBe('v2');
    expect(usesOf(next, 'v2')).toBe(1);
    expect(usesOf(next, 'v1')).toBe(1);
    expect(usesOf(next, 'nobody')).toBe(0);
  });

  it('links and unlinks', () => {
    expect(linkVariable(base(), 'z1', null).zones[0]!.variable).toBeNull();
    expect(linkVariable(base(), 'z2', 'v1').zones[1]!.variable).toBe('v1');
  });

  it('renames a variable, but not onto the name of another', () => {
    const doc = linkNewVariable(base(), 'z2', { id: 'v2', name: 'x', label: '', type: 'boolean' });
    expect(
      patchVariable(doc, 'v2', { name: 'inspire', label: 'Inspiration' }).variables[1]
    ).toEqual({
      id: 'v2',
      name: 'inspire',
      label: 'Inspiration',
      type: 'boolean'
    });
    expect(patchVariable(doc, 'v2', { name: 'nom' })).toBe(doc);
    // Its own name again is not a clash.
    expect(patchVariable(doc, 'v2', { name: 'x', label: 'Y' }).variables[1]!.label).toBe('Y');
    expect(patchVariable(doc, 'v1', { label: 'Nom complet' }).variables[0]!.label).toBe(
      'Nom complet'
    );
  });

  it('removes a variable and leaves its zones unlinked', () => {
    const doc = base();
    const next = removeVariable(doc, 'v1');
    expect(next.variables).toEqual([]);
    expect(next.zones[0]!.variable).toBeNull();
    expect(next.zones[1]).toBe(doc.zones[1]);
  });

  it('makes a document the template validation accepts', () => {
    let doc = linkNewVariable(base(), 'z2', variableFor(base(), base().zones[1]!, 'v2'));
    doc = pasteZones(doc, [doc.zones[0]!], 1, pages[1]!, newId).doc;
    doc = setKind(doc, 'z1', 'number');
    expect(() => parseVersion({ ...version(), ...doc })).not.toThrow();
  });
});
