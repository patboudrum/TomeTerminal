import { describe, expect, it } from 'vitest';
import {
  TEMPLATE_FORMAT,
  type StoredTemplate,
  type TemplateVersion,
  type Variable,
  type Zone
} from '../template/types';
import {
  PACK_FORMAT,
  PACK_KIND,
  PACK_LIMITS,
  PackError,
  packOf,
  readPack,
  versionFromPack,
  writePack
} from './pack';

const HASH = 'a'.repeat(64);

const variables: Variable[] = [
  { id: 'v-name', name: 'nom', label: 'Nom', type: 'text' },
  { id: 'v-str', name: 'force', label: 'Force', type: 'number' },
  { id: 'v-mod', name: 'mod_force', label: 'Mod', type: 'number', formula: '(force - 10) / 2' }
];

const zones: Zone[] = [
  {
    id: 'z1',
    page: 0,
    rect: { x: 40, y: 50, width: 120, height: 20 },
    kind: 'text',
    variable: 'v-name',
    label: 'Nom',
    align: 'left',
    fontSize: null,
    locked: false
  },
  {
    id: 'z2',
    page: 0,
    rect: { x: 40, y: 90, width: 30, height: 20 },
    kind: 'roll',
    variable: null,
    label: 'Attaque',
    align: 'center',
    fontSize: 10,
    locked: true,
    roll: '1d20 + {mod_force}'
  }
];

const version = (number: number, note = ''): TemplateVersion => ({
  format: TEMPLATE_FORMAT,
  number,
  createdAt: '2026-12-19T08:00:00.000Z',
  note,
  pdf: {
    file: `copy-${number}`,
    hash: HASH,
    size: 1234,
    name: 'Fiche.pdf',
    pages: [{ width: 595, height: 842 }]
  },
  zones,
  variables
});

const template: StoredTemplate = {
  id: 't1',
  name: 'Ma feuille',
  createdAt: '2026-12-19T08:00:00.000Z',
  updatedAt: '2026-12-19T08:00:00.000Z',
  versions: [version(1), version(2, 'Jets ajoutés')]
};

const reason = (text: string) => {
  try {
    readPack(text);
    return 'read';
  } catch (error) {
    return error instanceof PackError
      ? `${error.code}${error.reason ? `:${error.reason}` : ''}`
      : String(error);
  }
};

const pack = () => JSON.parse(writePack(packOf(template))) as Record<string, unknown>;
const text = (over: Record<string, unknown>) => JSON.stringify({ ...pack(), ...over });

describe('template pack', () => {
  it('is the latest version of a template, with no copy of the PDF and no name of one', () => {
    const made = packOf(template);
    expect(made).toEqual({
      format: PACK_FORMAT,
      kind: PACK_KIND,
      name: 'Ma feuille',
      note: 'Jets ajoutés',
      pdf: { hash: HASH, size: 1234, name: 'Fiche.pdf', pages: [{ width: 595, height: 842 }] },
      zones,
      variables
    });
    expect(JSON.stringify(made)).not.toContain('copy-2');
  });

  it('is written as readable JSON that reads back to the same pack', () => {
    const written = writePack(packOf(template));
    expect(written.endsWith('}\n')).toBe(true);
    expect(written).toContain('\n  "name": "Ma feuille"');
    expect(readPack(written)).toEqual(packOf(template));
  });

  it('refuses what is not JSON, not a pack, or a pack of another format', () => {
    expect(reason('not json')).toBe('notJson');
    expect(reason('[]')).toBe('notPack');
    expect(reason('null')).toBe('notPack');
    expect(reason('"x"')).toBe('notPack');
    expect(reason(text({ kind: 'tome-terminal/tables' }))).toBe('notPack');
    expect(reason(text({ format: 2 }))).toBe('unsupportedFormat');
    expect(reason('x'.repeat(PACK_LIMITS.chars + 1))).toBe('tooLarge');
  });

  it('refuses a missing, blank or too long name', () => {
    expect(reason(text({ name: undefined }))).toBe('invalidName');
    expect(reason(text({ name: 5 }))).toBe('invalidName');
    expect(reason(text({ name: '   ' }))).toBe('invalidName');
    expect(reason(text({ name: 'x'.repeat(101) }))).toBe('invalidName');
    expect(readPack(text({ name: '  Fiche  ' })).name).toBe('Fiche');
  });

  it('checks the content like a template: shape, bounds, formulas, rolls', () => {
    expect(reason(text({ pdf: undefined }))).toBe('invalid:invalidField');
    expect(reason(text({ pdf: 'x' }))).toBe('invalid:invalidField');
    expect(reason(text({ pdf: { hash: 'nope' } }))).toBe('invalid:invalidField');
    expect(reason(text({ zones: 'x' }))).toBe('invalid:invalidField');
    expect(
      reason(text({ zones: [{ ...zones[0], rect: { x: 900, y: 0, width: 50, height: 20 } }] }))
    ).toBe('invalid:outOfPage');
    expect(reason(text({ zones: [{ ...zones[0], variable: 'nope' }] }))).toBe(
      'invalid:unknownVariable'
    );
    expect(reason(text({ variables: [{ ...variables[2], formula: '1 +' }] }))).toBe(
      'invalid:invalidFormula'
    );
    expect(reason(text({ zones: [{ ...zones[1], roll: '{nope}' }], variables }))).toBe(
      'invalid:invalidRoll'
    );
  });

  it('drops what it does not know, so that a pack cannot smuggle anything in', () => {
    const read = readPack(
      text({ extra: 1, pdf: { ...(pack().pdf as object), file: '../../etc/passwd', path: '/x' } })
    );
    expect(JSON.stringify(read)).not.toContain('passwd');
    expect(Object.keys(read).sort()).toEqual([
      'format',
      'kind',
      'name',
      'note',
      'pdf',
      'variables',
      'zones'
    ]);
    expect(Object.keys(read.pdf).sort()).toEqual(['hash', 'name', 'pages', 'size']);
  });

  it('makes a version on a PDF, checking the zones against the pages that PDF really has', () => {
    const made = versionFromPack(
      packOf(template),
      {
        file: 'abc',
        hash: HASH,
        size: 1234,
        name: 'Mon.pdf',
        pages: [{ width: 595, height: 842 }]
      },
      '2026-12-20T00:00:00.000Z'
    );
    expect(made).toMatchObject({
      number: 1,
      note: 'Jets ajoutés',
      createdAt: '2026-12-20T00:00:00.000Z',
      pdf: { file: 'abc', name: 'Mon.pdf' }
    });
    const small = () =>
      versionFromPack(
        packOf(template),
        { file: 'abc', pages: [{ width: 100, height: 100 }] },
        '2026-12-20T00:00:00.000Z'
      );
    expect(small).toThrow(PackError);
    expect(small).toThrow(/outOfPage/);
  });

  it('lets an error that is not about the template through', () => {
    const broken = { ...packOf(template), zones: null } as unknown as ReturnType<typeof packOf>;
    expect(() =>
      versionFromPack(broken, { file: 'a', pages: [] }, '1970-01-01T00:00:00.000Z')
    ).toThrow(PackError);
    const boom = {
      get zones(): never {
        throw new RangeError('boom');
      }
    } as unknown as ReturnType<typeof packOf>;
    expect(() =>
      versionFromPack(boom, { file: 'a', pages: [] }, '1970-01-01T00:00:00.000Z')
    ).toThrow(RangeError);
  });
});
