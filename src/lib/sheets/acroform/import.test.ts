import { describe, expect, it } from 'vitest';
import { newZone, type EditorDoc } from '../editor/doc';
import { parseVersion } from '../template/parse';
import { TEMPLATE_LIMITS } from '../template/types';
import { pdfRef, version } from '../testing/template';
import { importFields, leafName } from './import';
import type { FormField } from './read';

const pages = [
  { width: 200, height: 100 },
  { width: 100, height: 50 }
];
const empty: EditorDoc = { zones: [], variables: [] };

function ids() {
  let count = 0;
  return () => `id${++count}`;
}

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

const run = (fields: FormField[], doc: EditorDoc = empty) =>
  importFields(doc, fields, pages, ids());

describe('leafName', () => {
  it('keeps the last part of a qualified name, without its index', () => {
    expect(leafName('topmostSubform[0].Page1[0].CharName[0]')).toBe('CharName');
    expect(leafName('Name')).toBe('Name');
    expect(leafName(' Name [3]')).toBe('Name');
    expect(leafName('')).toBe('');
  });
});

describe('importing form fields', () => {
  it('makes a zone and a variable of each kind of field', () => {
    const {
      doc,
      ids: added,
      report
    } = run([
      field({ name: 'Name', label: 'Character name', align: 'center', fontSize: 11.234 }),
      field({ name: 'Notes', type: 'multiline', rect: { x: 20, y: 40, width: 100, height: 40 } }),
      field({ name: 'Inspired', type: 'checkbox', rect: { x: 150, y: 20, width: 10, height: 10 } }),
      field({ name: 'Race', type: 'choice', rect: { x: 100, y: 20, width: 40, height: 12 } })
    ]);
    expect(report).toEqual({
      imported: 4,
      variables: 4,
      existing: 0,
      unsupported: 0,
      hidden: 0,
      unusable: 0,
      overLimit: 0
    });
    expect(added).toHaveLength(4);
    // Reading order: top to bottom, then left to right.
    expect(doc.zones.map((zone) => [zone.kind, zone.label])).toEqual([
      ['text', 'Character name'],
      ['text', 'Race'],
      ['checkbox', 'Inspired'],
      ['multiline', 'Notes']
    ]);
    expect(doc.zones[0]).toMatchObject({ align: 'center', fontSize: 11.23, locked: false });
    // A tick is centred, whatever the form said.
    expect(doc.zones[2]).toMatchObject({ align: 'center', fontSize: null });
    expect(doc.variables.map((variable) => [variable.name, variable.type])).toEqual([
      ['character_name', 'text'],
      ['race', 'text'],
      ['inspired', 'boolean'],
      ['notes', 'text']
    ]);
    for (const zone of doc.zones) {
      expect(doc.variables.find((variable) => variable.id === zone.variable)).toBeDefined();
    }
    expect(added).toEqual(doc.zones.map((zone) => zone.id));
  });

  it('gives widgets of one field one variable, across pages', () => {
    const { doc, report } = run([
      field({ name: 'Name' }),
      field({ name: 'Name', page: 1, rect: { x: 10, y: 10, width: 50, height: 10 } })
    ]);
    expect(doc.zones).toHaveLength(2);
    expect(doc.variables).toHaveLength(1);
    expect(doc.zones[0]!.variable).toBe(doc.zones[1]!.variable);
    expect(report).toMatchObject({ imported: 2, variables: 1 });
  });

  it('does not share a variable between a text and a tick of the same name', () => {
    const { doc } = run([
      field({ name: 'Armor' }),
      field({ name: 'Armor', type: 'checkbox', rect: { x: 100, y: 20, width: 10, height: 10 } })
    ]);
    expect(doc.variables.map((variable) => [variable.name, variable.type])).toEqual([
      ['armor', 'text'],
      ['armor_2', 'boolean']
    ]);
  });

  it('names after the leaf when there is no tooltip, and keeps names apart', () => {
    const { doc } = run([
      field({ name: 'Page1[0].Name[0]' }),
      field({ name: 'Page2[0].Name[0]', rect: { x: 20, y: 40, width: 60, height: 12 } }),
      field({ name: '123', rect: { x: 20, y: 60, width: 60, height: 12 } })
    ]);
    expect(doc.variables.map((variable) => [variable.name, variable.label])).toEqual([
      ['name', 'Name'],
      ['name_2', 'Name'],
      ['v_123', '123']
    ]);
  });

  it('leaves a field with no name to be linked', () => {
    const { doc, report } = run([
      field({ name: '' }),
      field({ name: '', rect: { x: 20, y: 50, width: 20, height: 12 } })
    ]);
    expect(doc.zones.map((zone) => zone.variable)).toEqual([null, null]);
    expect(doc.zones.map((zone) => zone.label)).toEqual(['', '']);
    expect(report).toMatchObject({ imported: 2, variables: 0 });
  });

  it('leaves out, and counts, what a zone cannot hold', () => {
    const { doc, report } = run([
      field({ name: 'a', type: 'radio' }),
      field({ name: 'b', type: 'button' }),
      field({ name: 'c', type: 'other' }),
      field({ name: 'd', hidden: true }),
      field({ name: 'e', page: 5 }),
      field({ name: 'f', rect: { x: 500, y: 20, width: 60, height: 12 } }),
      field({ name: 'g', rect: { x: -80, y: 20, width: 60, height: 12 } }),
      field({ name: 'h', rect: { x: 20, y: 120, width: 60, height: 12 } }),
      field({ name: 'i', rect: { x: 20, y: -30, width: 60, height: 12 } })
    ]);
    expect(report).toEqual({
      imported: 0,
      variables: 0,
      existing: 0,
      unsupported: 3,
      hidden: 1,
      unusable: 5,
      overLimit: 0
    });
    expect(doc).toBe(empty);
  });

  it('brings a field that spills over the edge, or is too small, back to a usable zone', () => {
    const { doc } = run([
      field({ name: 'a', rect: { x: 190, y: 20, width: 30, height: 12 } }),
      field({ name: 'b', rect: { x: 20, y: 50, width: 2, height: 2 } })
    ]);
    expect(doc.zones[0]!.rect).toEqual({ x: 170, y: 20, width: 30, height: 12 });
    expect(doc.zones[1]!.rect).toEqual({ x: 20, y: 50, width: 6, height: 6 });
    // What it makes is a valid version.
    const parsed = parseVersion(
      version({ pdf: pdfRef({ pages }), zones: doc.zones, variables: doc.variables })
    );
    expect(parsed.zones).toHaveLength(2);
  });

  it('never doubles what is already there, and so can be run twice', () => {
    const drawn = newZone('mine', 0, { x: 20, y: 20, width: 60, height: 12 }, 'text');
    const first = run(
      [field(), field({ name: 'Class', rect: { x: 20, y: 40, width: 60, height: 12 } })],
      {
        zones: [drawn],
        variables: []
      }
    );
    expect(first.report).toMatchObject({ imported: 1, existing: 1, variables: 1 });
    expect(first.doc.zones.map((zone) => zone.id)).toContain('mine');
    expect(first.doc.variables.map((variable) => variable.name)).toEqual(['class']);
    const again = importFields(
      first.doc,
      [field(), field({ name: 'Class', rect: { x: 20, y: 40, width: 60, height: 12 } })],
      pages,
      ids()
    );
    expect(again.report).toMatchObject({ imported: 0, existing: 2 });
    expect(again.doc).toBe(first.doc);
    expect(again.ids).toEqual([]);
    // The same place on another page is another zone.
    expect(
      run([field({ page: 1, rect: drawn.rect })], { zones: [drawn], variables: [] }).report.imported
    ).toBe(1);
  });

  it('takes a name that the variables of the template already hold', () => {
    const { doc } = run([field({ name: 'Name' })], {
      zones: [],
      variables: [{ id: 'old', name: 'name', label: 'Name', type: 'text' }]
    });
    expect(doc.variables.map((variable) => variable.name)).toEqual(['name', 'name_2']);
  });

  it('cuts long labels and drops absurd sizes', () => {
    const long = 'x'.repeat(300);
    const { doc } = run([field({ label: long, fontSize: 500 })]);
    expect(doc.zones[0]!.label).toHaveLength(TEMPLATE_LIMITS.label);
    expect(doc.zones[0]!.fontSize).toBeNull();
    expect(doc.variables[0]!.label).toHaveLength(TEMPLATE_LIMITS.label);
    expect(doc.variables[0]!.name.length).toBeLessThanOrEqual(30);
  });

  it('stops at the template limits and counts what it left', () => {
    const zones = Array.from({ length: TEMPLATE_LIMITS.zones - 1 }, (_, index) =>
      newZone(`z${index}`, 0, { x: 0, y: 0, width: 10 + index / 1000, height: 10 }, 'text')
    );
    const full = run(
      [field({ name: '' }), field({ name: '', rect: { x: 20, y: 50, width: 20, height: 12 } })],
      {
        zones,
        variables: []
      }
    );
    expect(full.report).toMatchObject({ imported: 1, overLimit: 1 });

    const variables = Array.from({ length: TEMPLATE_LIMITS.variables }, (_, index) => ({
      id: `v${index}`,
      name: `v${index}`,
      label: '',
      type: 'text' as const
    }));
    // No room for a variable: the field is left, whole; a field already named keeps its place.
    const crowded = run(
      [field({ name: 'New' }), field({ name: '', rect: { x: 20, y: 50, width: 20, height: 12 } })],
      { zones: [], variables }
    );
    expect(crowded.report).toMatchObject({ imported: 1, overLimit: 1 });
  });
});
