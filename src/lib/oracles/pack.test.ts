import { describe, expect, it } from 'vitest';
import { LOCALES, REFERENCE_LOCALE } from '$lib/i18n/catalogs';
import { BUILTIN_PACK_ID, BUILTIN_PACKS, builtinPack, exportableCopy } from './builtin';
import { PACK_LIMITS, PackError, parsePack, readPack, writePack, type OraclePack } from './pack';

const minimal = {
  format: 1,
  id: 'mine',
  name: 'Mine',
  language: 'fr-CA',
  generators: [{ id: 'weather', name: 'Météo', columns: [{ name: 'Ciel', entries: ['gris'] }] }]
};

const [generator] = minimal.generators;
const [column] = generator!.columns;

function rejected(data: unknown): PackError {
  try {
    parsePack(data);
  } catch (error) {
    if (error instanceof PackError) return error;
    throw error;
  }
  throw new Error('accepted');
}

const withColumn = (changes: object) => ({
  ...minimal,
  generators: [{ ...generator, columns: [{ ...column, ...changes }] }]
});

describe('parsePack', () => {
  it('keeps the known fields only, trimmed', () => {
    const pack = parsePack({
      ...withColumn({ entries: ['  gris ', 'clair'], weight: 2 }),
      name: ' Mine ',
      secret: true
    });
    expect(pack).toEqual({
      ...minimal,
      generators: [{ ...generator, columns: [{ name: 'Ciel', entries: ['gris', 'clair'] }] }]
    });
  });

  it('keeps the author and the license when given', () => {
    const pack = parsePack({ ...minimal, author: 'Moi', license: 'CC0-1.0' });
    expect(pack).toMatchObject({ author: 'Moi', license: 'CC0-1.0' });
  });

  it.each<[string, unknown]>([
    ['pack', null],
    ['pack', []],
    ['language', { ...minimal, language: 'français' }],
    ['language', { ...minimal, language: 4 }],
    ['id', { ...minimal, id: 'a b' }],
    ['id', { ...minimal, id: 3 }],
    ['name', { ...minimal, name: '  ' }],
    ['name', { ...minimal, name: 'a'.repeat(PACK_LIMITS.name + 1) }],
    ['author', { ...minimal, author: 3 }],
    ['license', { ...minimal, license: '' }],
    ['generators', { ...minimal, generators: [] }],
    ['generators', { ...minimal, generators: {} }],
    ['generators', { ...minimal, generators: Array(PACK_LIMITS.generators + 1).fill(generator) }],
    ['generators[0]', { ...minimal, generators: ['x'] }],
    ['generators[0].id', { ...minimal, generators: [{ ...generator, id: '' }] }],
    ['generators[0].columns', { ...minimal, generators: [{ ...generator, columns: [] }] }],
    ['generators[0].columns[0].name', withColumn({ name: undefined })],
    ['generators[0].columns[0].entries', withColumn({ entries: [] })],
    ['generators[0].columns[0].entries[1]', withColumn({ entries: ['a', 4] })],
    ['generators[0].columns[0].entries[0]', withColumn({ entries: ['a'.repeat(501)] })]
  ])('refuses a bad %s', (field, data) => {
    expect(rejected(data)).toMatchObject({ code: 'invalidField', field });
  });

  it('refuses another format, and twice the same generator', () => {
    expect(rejected({ ...minimal, format: 2 }).code).toBe('unsupportedFormat');
    expect(rejected({ ...minimal, generators: [generator, generator] }).code).toBe('duplicateId');
  });
});

describe('pack files', () => {
  it('reads back what it writes, byte order mark included', () => {
    const pack = parsePack(minimal);
    expect(readPack(writePack(pack))).toEqual(pack);
    expect(readPack(`\uFEFF${writePack(pack)}`)).toEqual(pack);
  });

  it('says when a file is not JSON', () => {
    expect(() => readPack('| a | b |')).toThrow(
      expect.objectContaining({ code: 'invalidJson', field: undefined })
    );
  });
});

describe('built-in packs', () => {
  it('exist in every language of the interface, with the same generators', () => {
    expect(Object.keys(BUILTIN_PACKS).sort()).toEqual(LOCALES);
    const shape = (pack: OraclePack) =>
      pack.generators.map(({ id, columns }) => [id, columns.map((c) => c.entries.length)]);
    for (const locale of LOCALES) {
      const pack = builtinPack(locale);
      expect(pack).toMatchObject({ id: BUILTIN_PACK_ID, language: locale });
      expect(pack.license).toBe('GPL-3.0-or-later');
      expect(shape(pack)).toEqual(shape(builtinPack(REFERENCE_LOCALE)));
      expect(pack.generators.map(({ id }) => id)).toEqual(['npc', 'location', 'hook', 'twist']);
      for (const { columns } of pack.generators) {
        for (const { entries } of columns) expect(new Set(entries).size).toBe(entries.length);
      }
    }
  });

  it('falls back to the reference language', () => {
    expect(builtinPack('xx')).toBe(builtinPack(REFERENCE_LOCALE));
  });

  it('are exported under an id that can be imported', () => {
    const copy = exportableCopy(builtinPack('en'));
    expect(copy.id).not.toBe(BUILTIN_PACK_ID);
    expect(parsePack(copy)).toEqual(copy);
    const own = parsePack(minimal);
    expect(exportableCopy(own)).toBe(own);
  });
});
