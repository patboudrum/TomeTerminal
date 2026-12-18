import { describe, expect, it } from 'vitest';
import { CSS_UNITS } from '../pdf';
import { pdfRef, version, zone } from '../testing/template';
import { filesOf, firstVersion, newTemplate, nextVersion, pageSizesInPoints } from './make';
import { parseTemplate } from './parse';

const NOW = '2026-12-19T08:00:00.000Z';
const template = () => newTemplate('t1', '  Feuille  ', version(), NOW);

describe('pageSizesInPoints', () => {
  it('turns CSS pixels at 100 % into points, to 1/100', () => {
    expect(
      pageSizesInPoints([
        { width: 595.28 * CSS_UNITS, height: 841.89 * CSS_UNITS },
        { width: 96, height: 192 }
      ])
    ).toEqual([
      { width: 595.28, height: 841.89 },
      { width: 72, height: 144 }
    ]);
  });
});

describe('new templates', () => {
  it('starts with a first version holding nothing', () => {
    const first = firstVersion(pdfRef(), NOW);
    expect(first).toMatchObject({ number: 1, zones: [], variables: [], note: '' });
    const made = newTemplate('t1', ' Feuille ', first, NOW);
    expect(made).toMatchObject({ name: 'Feuille', createdAt: NOW, updatedAt: NOW });
    expect(parseTemplate(made)).toEqual(made);
  });
});

describe('nextVersion', () => {
  it('copies the zones and the variables to the next number', () => {
    const { version: next, dropped } = nextVersion(template(), pdfRef(), NOW, 'Corrections');
    expect(dropped).toBe(0);
    expect(next).toMatchObject({ number: 2, createdAt: NOW, note: 'Corrections' });
    expect(next.zones).toEqual(version().zones);
    expect(next.variables).toEqual(version().variables);
  });

  it('keeps the copy of the PDF when it is the same file', () => {
    // Same hash, another name on disk and in the picker: the first copy stays the one.
    const other = pdfRef({ file: 'file-2', name: 'Renamed.pdf' });
    expect(nextVersion(template(), other, NOW).version.pdf).toEqual(pdfRef());
  });

  it('takes the new PDF when the file differs', () => {
    const other = pdfRef({ file: 'file-2', hash: 'b'.repeat(64), name: 'v2.pdf' });
    expect(nextVersion(template(), other, NOW).version.pdf).toEqual(other);
  });

  it('leaves behind the zones that no longer fit the new PDF, and counts them', () => {
    const smaller = pdfRef({
      file: 'file-2',
      hash: 'b'.repeat(64),
      // The first page shrinks under z1 (x 10 to 110, y 20 to 50); the second page is gone.
      pages: [{ width: 100, height: 100 }]
    });
    const { version: next, dropped } = nextVersion(template(), smaller, NOW);
    expect(dropped).toBe(2);
    expect(next.zones).toEqual([]);
    // The variables stay: a sheet's values are kept under them.
    expect(next.variables).toEqual(version().variables);
  });

  it('keeps the zones that still fit', () => {
    const wider = pdfRef({
      file: 'file-2',
      hash: 'b'.repeat(64),
      pages: [{ width: 800, height: 1000 }]
    });
    const { version: next, dropped } = nextVersion(template(), wider, NOW);
    expect(next.zones.map((kept) => kept.id)).toEqual(['z1']);
    expect(dropped).toBe(1);
  });

  it('follows the latest version, and its result is a valid template', () => {
    const base = template();
    const second = nextVersion(base, pdfRef(), NOW).version;
    const withTwo = { ...base, versions: [...base.versions, second] };
    const third = nextVersion(withTwo, pdfRef(), NOW).version;
    expect(third.number).toBe(3);
    expect(
      parseTemplate({ ...withTwo, versions: [...withTwo.versions, third] }).versions
    ).toHaveLength(3);
  });

  it('does not change the version it follows', () => {
    const base = template();
    const before = structuredClone(base);
    nextVersion(base, pdfRef({ hash: 'c'.repeat(64) }), NOW);
    expect(base).toEqual(before);
    expect(zone().id).toBe('z1');
  });
});

describe('filesOf', () => {
  it('lists each copy of a PDF once, even when versions share it', () => {
    const base = template();
    const shared = nextVersion(base, pdfRef(), NOW).version;
    const changed = {
      ...shared,
      number: 3,
      pdf: pdfRef({ file: 'file-2', hash: 'b'.repeat(64) })
    };
    expect(filesOf({ ...base, versions: [...base.versions, shared, changed] })).toEqual([
      'file-1',
      'file-2'
    ]);
  });
});
