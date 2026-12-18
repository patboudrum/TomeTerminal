import { describe, expect, it } from 'vitest';
import { pdfRef, version, zone } from '../testing/template';
import { TemplateError, type TemplateErrorCode } from './errors';
import { PAGE_TOLERANCE, parseTemplate, parseVersion } from './parse';
import { TEMPLATE_LIMITS } from './types';

const spoil = (change: (copy: Record<string, unknown>) => void): unknown => {
  const copy = structuredClone(version()) as unknown as Record<string, unknown>;
  change(copy);
  return copy;
};

function codeOf(data: unknown): TemplateErrorCode | undefined {
  try {
    parseVersion(data);
  } catch (error) {
    if (error instanceof TemplateError) return error.code;
    throw error;
  }
  return undefined;
}

describe('parseVersion', () => {
  it('accepts a valid version and returns an equal, fresh object', () => {
    const made = version();
    const parsed = parseVersion(structuredClone(made));
    expect(parsed).toEqual(made);
    expect(parsed).not.toBe(made);
  });

  it('keeps only the known fields', () => {
    const parsed = parseVersion(
      spoil((v) => {
        v.extra = 1;
        (v.zones as Record<string, unknown>[])[0]!.extra = 2;
      })
    );
    expect(parsed).toEqual(version());
  });

  it('fills what a zone may leave out', () => {
    const parsed = parseVersion(
      spoil((v) => {
        v.zones = [{ id: 'z', page: 0, rect: zone().rect, kind: 'number', variable: 'v-hp' }];
      })
    );
    expect(parsed.zones[0]).toMatchObject({
      label: '',
      align: 'left',
      fontSize: null,
      locked: false
    });
  });

  it('allows a zone with no variable yet', () => {
    expect(
      parseVersion(
        spoil((v) => {
          v.zones = [{ ...zone(), variable: null }];
        })
      ).zones[0]?.variable
    ).toBeNull();
  });

  it.each<[string, (v: Record<string, unknown>) => void, TemplateErrorCode]>([
    ['another format', (v) => (v.format = 2), 'unsupportedFormat'],
    ['no format', (v) => delete v.format, 'unsupportedFormat'],
    ['a version number of 0', (v) => (v.number = 0), 'invalidField'],
    ['a fractional version number', (v) => (v.number = 1.5), 'invalidField'],
    ['a bad date', (v) => (v.createdAt = 'yesterday'), 'invalidField'],
    [
      'a note that is too long',
      (v) => (v.note = 'x'.repeat(TEMPLATE_LIMITS.note + 1)),
      'invalidField'
    ],
    ['a note that is not text', (v) => (v.note = 3), 'invalidField'],
    ['no pages', (v) => ((v.pdf as Record<string, unknown>).pages = []), 'invalidField'],
    [
      'a page of no size',
      (v) => ((v.pdf as Record<string, unknown>).pages = [{ width: 0, height: 5 }]),
      'invalidField'
    ],
    [
      'a file name with a separator',
      (v) => ((v.pdf as Record<string, unknown>).file = '../x'),
      'invalidField'
    ],
    [
      'a file name in capitals',
      (v) => ((v.pdf as Record<string, unknown>).file = 'File'),
      'invalidField'
    ],
    ['a short hash', (v) => ((v.pdf as Record<string, unknown>).hash = 'abc'), 'invalidField'],
    ['a negative size', (v) => ((v.pdf as Record<string, unknown>).size = -1), 'invalidField'],
    [
      'a zone on a page that does not exist',
      (v) => ((v.zones as { page: number }[])[0]!.page = 2),
      'invalidField'
    ],
    [
      'a zone variable that is not an id',
      (v) => ((v.zones as { variable: unknown }[])[0]!.variable = 'a b'),
      'invalidField'
    ],
    [
      'a zone variable that is not text',
      (v) => ((v.zones as { variable: unknown }[])[0]!.variable = 4),
      'invalidField'
    ],
    [
      'a zone of unknown kind',
      (v) => ((v.zones as { kind: string }[])[0]!.kind = 'dial'),
      'invalidField'
    ],
    [
      'a zone of no width',
      (v) => ((v.zones as { rect: { width: number } }[])[0]!.rect.width = 0),
      'invalidField'
    ],
    [
      'a zone at NaN',
      (v) => ((v.zones as { rect: { x: number } }[])[0]!.rect.x = NaN),
      'invalidField'
    ],
    [
      'a zone far outside its page',
      (v) => ((v.zones as { rect: { x: number } }[])[0]!.rect.x = 590),
      'outOfPage'
    ],
    [
      'a font size of 0',
      (v) => ((v.zones as { fontSize: number }[])[0]!.fontSize = 0),
      'invalidField'
    ],
    [
      'a font size beyond the limit',
      (v) => ((v.zones as { fontSize: number }[])[0]!.fontSize = 201),
      'invalidField'
    ],
    [
      'a locked that is not a boolean',
      (v) => ((v.zones as { locked: unknown }[])[0]!.locked = 'yes'),
      'invalidField'
    ],
    ['the same zone twice', (v) => ((v.zones as { id: string }[])[1]!.id = 'z1'), 'duplicate'],
    [
      'the same variable twice',
      (v) => ((v.variables as { id: string }[])[1]!.id = 'v-name'),
      'duplicate'
    ],
    [
      'the same variable name twice',
      (v) => ((v.variables as { name: string }[])[1]!.name = 'nom'),
      'duplicate'
    ],
    [
      'a variable name with capitals',
      (v) => ((v.variables as { name: string }[])[0]!.name = 'Nom'),
      'invalidField'
    ],
    [
      'a variable name starting with a digit',
      (v) => ((v.variables as { name: string }[])[0]!.name = '1pv'),
      'invalidField'
    ],
    [
      'a variable of unknown type',
      (v) => ((v.variables as { type: string }[])[0]!.type = 'date'),
      'invalidField'
    ],
    [
      'a zone of a variable that does not exist',
      (v) => ((v.zones as { variable: string }[])[0]!.variable = 'nope'),
      'unknownVariable'
    ],
    [
      'a checkbox on a text variable',
      (v) => ((v.zones as { variable: string }[])[1]!.variable = 'v-name'),
      'mismatch'
    ],
    [
      'a number zone on a text variable',
      (v) => Object.assign((v.zones as object[])[0]!, { kind: 'number' }),
      'mismatch'
    ],
    [
      'too many zones',
      (v) => (v.zones = new Array(TEMPLATE_LIMITS.zones + 1).fill(zone())),
      'tooMany'
    ],
    ['zones that are not a list', (v) => (v.zones = {}), 'invalidField'],
    ['a pdf that is not an object', (v) => (v.pdf = 'x.pdf'), 'invalidField']
  ])('refuses %s', (_name, change, code) => {
    expect(codeOf(spoil(change))).toBe(code);
  });

  it('refuses what is not an object', () => {
    for (const data of [null, 3, 'x', [], undefined]) expect(codeOf(data)).toBe('invalidField');
  });

  it('lets a zone overhang its page by the tolerance, and no more', () => {
    const at = (x: number) =>
      codeOf(
        spoil(
          (v) =>
            ((v.zones as { rect: { x: number; width: number } }[])[0] = {
              ...zone(),
              rect: { x, y: 0, width: 100, height: 10 }
            } as never)
        )
      );
    expect(at(-PAGE_TOLERANCE)).toBeUndefined();
    expect(at(595 - 100 + PAGE_TOLERANCE)).toBeUndefined();
    expect(at(-PAGE_TOLERANCE - 0.1)).toBe('outOfPage');
    expect(at(595 - 100 + PAGE_TOLERANCE + 0.1)).toBe('outOfPage');
  });

  it('checks a zone against the size of its own page', () => {
    const data = spoil((v) => {
      v.pdf = pdfRef({
        pages: [
          { width: 595, height: 842 },
          { width: 200, height: 200 }
        ]
      });
    });
    // z2 is on the second page, which is 200 wide: it still fits at (5, 5).
    expect(codeOf(data)).toBeUndefined();
    expect(
      codeOf(
        spoil((v) => {
          v.pdf = pdfRef({
            pages: [
              { width: 595, height: 842 },
              { width: 10, height: 10 }
            ]
          });
        })
      )
    ).toBe('outOfPage');
  });
});

describe('parseTemplate', () => {
  const stored = (over: Record<string, unknown> = {}) => ({
    id: 't1',
    name: ' Ma feuille ',
    createdAt: '2026-12-18T12:00:00.000Z',
    updatedAt: '2026-12-18T12:00:00.000Z',
    versions: [version(), version({ number: 2 })],
    ...over
  });

  it('accepts versions numbered one after the other and trims the name', () => {
    const parsed = parseTemplate(stored());
    expect(parsed.name).toBe('Ma feuille');
    expect(parsed.versions.map((v) => v.number)).toEqual([1, 2]);
  });

  it.each([
    ['no version', { versions: [] }],
    ['a version missing', { versions: [version(), version({ number: 3 })] }],
    ['versions out of order', { versions: [version({ number: 2 }), version()] }],
    ['a blank name', { name: '  ' }],
    ['a name that is too long', { name: 'x'.repeat(TEMPLATE_LIMITS.name + 1) }],
    ['an id with a space', { id: 'a b' }],
    ['a bad date', { updatedAt: 'x' }],
    ['a version that is not valid', { versions: [version({ number: 0 })] }]
  ])('refuses %s', (_name, over) => {
    expect(() => parseTemplate(stored(over))).toThrow(TemplateError);
  });
});
