import { describe, expect, it } from 'vitest';
import { TEMPLATE_FORMAT, type TemplateVersion, type Variable, type Zone } from '../template/types';
import { marksOf } from './content';

const variable = (id: string, type: Variable['type'], over: Partial<Variable> = {}): Variable => ({
  id,
  name: id,
  label: id,
  type,
  ...over
});

const zone = (
  id: string,
  kind: Zone['kind'],
  variableId: string | null,
  over: Partial<Zone> = {}
): Zone => ({
  id,
  page: 0,
  rect: { x: 0, y: 0, width: 50, height: 10 },
  kind,
  variable: variableId,
  label: '',
  align: 'left',
  fontSize: null,
  locked: false,
  ...over
});

const version = (zones: Zone[], variables: Variable[]): TemplateVersion => ({
  format: TEMPLATE_FORMAT,
  number: 1,
  createdAt: '2026-12-19T00:00:00.000Z',
  note: '',
  pdf: { file: 'f', hash: 'h', size: 1, name: 'a.pdf', pages: [{ width: 100, height: 100 }] },
  zones,
  variables
});

describe('marks of a sheet', () => {
  const variables = [
    variable('name', 'text'),
    variable('hp', 'number'),
    variable('brave', 'boolean'),
    variable('mod', 'number', { formula: 'hp * 2' })
  ];

  it('writes text, numbers, ticks and calculated values, in the order of the zones', () => {
    const zones = [
      zone('a', 'text', 'name'),
      zone('b', 'counter', 'hp'),
      zone('c', 'checkbox', 'brave'),
      zone('d', 'number', 'mod')
    ];
    const marks = marksOf(version(zones, variables), { name: 'Élodie', hp: 6, brave: true });
    expect(marks.map((mark) => (mark.kind === 'text' ? mark.text : 'tick'))).toEqual([
      'Élodie',
      '6',
      'tick',
      '12'
    ]);
    expect(marks.map((mark) => mark.zone.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('writes nothing for what is empty, unticked, unlinked, or a roll button', () => {
    const zones = [
      zone('a', 'text', 'name'),
      zone('b', 'number', 'hp'),
      zone('c', 'checkbox', 'brave'),
      zone('d', 'text', null),
      zone('e', 'roll', null, { roll: '1d20' }),
      zone('f', 'text', 'gone')
    ];
    expect(marksOf(version(zones, variables), {})).toEqual([]);
  });

  it('writes a zero, which is a value', () => {
    const marks = marksOf(version([zone('b', 'number', 'hp')], variables), { hp: 0 });
    expect(marks).toMatchObject([{ kind: 'text', text: '0' }]);
  });

  it('writes the calculated values even if the sheet holds a stale one', () => {
    const marks = marksOf(version([zone('d', 'number', 'mod')], variables), { hp: 4, mod: 99 });
    expect(marks).toMatchObject([{ text: '8' }]);
  });

  it('writes nothing for a calculated variable that has no value', () => {
    const broken = [
      variable('hp', 'number'),
      variable('x', 'number', { formula: '1 / (hp - hp)' })
    ];
    expect(marksOf(version([zone('d', 'number', 'x')], broken), { hp: 4 })).toEqual([]);
  });

  it('works out nothing when the formulas of a version cannot be compiled', () => {
    const cycle = [
      variable('a', 'number', { formula: 'b' }),
      variable('b', 'number', { formula: 'a' }),
      variable('n', 'number')
    ];
    const marks = marksOf(version([zone('1', 'number', 'a'), zone('2', 'number', 'n')], cycle), {
      n: 3
    });
    expect(marks).toMatchObject([{ text: '3' }]);
  });
});
