import { describe, expect, it, vi } from 'vitest';
import { LIBRARY_MIGRATIONS } from '$lib/storage/library-schema';
import { migrate } from '$lib/storage/migrations';
import { nodeDatabase } from '$lib/storage/testing/node-database';
import { fingerprint } from '../fingerprint';
import { VersionLockedError } from './errors';
import { cleanName, createTemplateLibrary, SheetFileError, type PdfSource } from './library';
import { PackError, packOf } from '../pack/pack';
import { createTemplateStore } from './store';
import { latestVersion } from './types';

const bytesOf = (text: string) => new TextEncoder().encode(`%PDF-1.7 ${text}`);

async function source(text: string, name = `${text}.pdf`): Promise<PdfSource> {
  const bytes = bytesOf(text);
  return {
    name,
    bytes,
    hash: await fingerprint(bytes),
    size: bytes.byteLength,
    pages: [{ width: 595, height: 842 }]
  };
}

async function setup() {
  const db = nodeDatabase();
  await migrate(db, LIBRARY_MIGRATIONS);
  const store = createTemplateStore(async () => db);
  const disk = new Map<string, Uint8Array>();
  const files = {
    keep: vi.fn(async (file: string, bytes: Uint8Array) => {
      if (disk.has(file)) throw new Error('exists');
      disk.set(file, bytes);
    }),
    read: vi.fn(async (file: string) => {
      const bytes = disk.get(file);
      if (!bytes) throw 'missing';
      return bytes;
    }),
    erase: vi.fn(async (names: readonly string[]) => names.forEach((name) => disk.delete(name)))
  };
  let count = 0;
  let minute = 0;
  const library = createTemplateLibrary({
    store,
    files,
    fingerprint,
    now: () => new Date(Date.UTC(2026, 11, 19, 8, minute++)),
    newId: () => `id-${++count}`
  });
  return { db, store, disk, files, library };
}

describe('template library', () => {
  it('makes a template of one version and keeps the PDF under its own name', async () => {
    const { library, store, disk } = await setup();
    const made = await library.create('  Ma feuille ', await source('a'));
    expect(made.name).toBe('Ma feuille');
    expect(made.versions).toHaveLength(1);
    expect(latestVersion(made).pdf).toMatchObject({ name: 'a.pdf', file: 'id-1' });
    expect(await store.find(made.id)).toEqual(made);
    expect([...disk.keys()]).toEqual(['id-1']);
    expect(await library.read(latestVersion(made).pdf)).toEqual(bytesOf('a'));
  });

  it('refuses a blank name before touching anything', async () => {
    const { library, files } = await setup();
    await expect(library.create('   ', await source('a'))).rejects.toThrow();
    expect(files.keep).not.toHaveBeenCalled();
  });

  it('keeps no copy when the row cannot be written', async () => {
    const { library, store, disk } = await setup();
    vi.spyOn(store, 'insert').mockRejectedValue(new Error('disk full'));
    await expect(library.create('A', await source('a'))).rejects.toThrow('disk full');
    expect(disk.size).toBe(0);
  });

  it('writes no row when the copy cannot be made', async () => {
    const { library, store, files } = await setup();
    files.keep.mockRejectedValueOnce(new Error('no space'));
    await expect(library.create('A', await source('a'))).rejects.toThrow('no space');
    expect(await store.list()).toEqual([]);
  });

  it('adds a version on another PDF with its own copy', async () => {
    const { library, store, disk } = await setup();
    const made = await library.create('A', await source('a'));
    const { template, dropped } = await library.addVersion(
      made.id,
      await source('b'),
      ' Mise à jour '
    );
    expect(dropped).toBe(0);
    expect(template.versions.map((v) => v.number)).toEqual([1, 2]);
    expect(latestVersion(template)).toMatchObject({ note: 'Mise à jour' });
    expect(latestVersion(template).pdf.file).not.toBe(made.versions[0]!.pdf.file);
    expect(disk.size).toBe(2);
    expect(await store.find(made.id)).toEqual(template);
  });

  it('adds a version on the same PDF without a second copy', async () => {
    const { library, disk, files } = await setup();
    const made = await library.create('A', await source('a'));
    const { template } = await library.addVersion(made.id, await source('a', 'copie.pdf'));
    expect(files.keep).toHaveBeenCalledTimes(1);
    expect(disk.size).toBe(1);
    expect(template.versions[1]!.pdf.file).toBe(template.versions[0]!.pdf.file);
  });

  it('erases the new copy when the version cannot be written', async () => {
    const { library, store, disk } = await setup();
    const made = await library.create('A', await source('a'));
    vi.spyOn(store, 'addVersion').mockRejectedValue(new Error('locked'));
    await expect(library.addVersion(made.id, await source('b'))).rejects.toThrow('locked');
    expect([...disk.keys()]).toEqual(['id-1']);
  });

  it('still reports the failed write when the new copy cannot be erased either', async () => {
    const { library, store, files } = await setup();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(store, 'insert').mockRejectedValue(new Error('locked'));
    files.erase.mockRejectedValueOnce(new Error('busy'));
    await expect(library.create('A', await source('a'))).rejects.toThrow('locked');
    expect(console.error).toHaveBeenCalledWith(new Error('busy'));
  });

  it('refuses a version for a template that is gone', async () => {
    const { library, files } = await setup();
    await expect(library.addVersion('nope', await source('a'))).rejects.toThrow();
    expect(files.keep).not.toHaveBeenCalled();
  });

  it('renames, trimmed, and refuses a blank name', async () => {
    const { library, store } = await setup();
    const made = await library.create('A', await source('a'));
    await library.rename(made.id, '  B  ');
    expect((await store.find(made.id))?.name).toBe('B');
    await expect(library.rename(made.id, ' ')).rejects.toThrow();
  });

  it('says a PDF is missing when its file is gone', async () => {
    const { library, disk } = await setup();
    const made = await library.create('A', await source('a'));
    disk.clear();
    await expect(library.read(latestVersion(made).pdf)).rejects.toMatchObject({
      reason: 'missing'
    });
  });

  it('says a PDF is corrupted when it is no longer what was kept', async () => {
    const { library, disk } = await setup();
    const made = await library.create('A', await source('a'));
    disk.set('id-1', bytesOf('tampered'));
    const failure = await library.read(latestVersion(made).pdf).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(SheetFileError);
    expect(failure).toMatchObject({ reason: 'corrupted' });
  });

  it('passes on any other failure to read', async () => {
    const { library, files } = await setup();
    const made = await library.create('A', await source('a'));
    files.read.mockRejectedValueOnce(new Error('permission denied'));
    await expect(library.read(latestVersion(made).pdf)).rejects.toThrow('permission denied');
  });
});

describe('template library defaults', () => {
  it('uses the clock and random identifiers that parse as valid', async () => {
    const { store, files } = await setup();
    const library = createTemplateLibrary({ store, files, fingerprint });
    const made = await library.create('A', await source('a'));
    expect(made.createdAt).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(await store.find(made.id)).toEqual(made);
  });
});

describe('cleanName', () => {
  it('trims and cuts at the limit', () => {
    expect(cleanName('  x ')).toBe('x');
    expect(cleanName('y'.repeat(300))).toHaveLength(100);
  });

  describe('saving the content of a version', () => {
    it('writes the zones and variables of the latest version', async () => {
      const { library, store } = await setup();
      const made = await library.create('Feuille', await source('a'));
      const zone = {
        id: 'z1',
        page: 0,
        rect: { x: 10, y: 10, width: 50, height: 20 },
        kind: 'text' as const,
        variable: 'v1',
        label: 'Nom',
        align: 'left' as const,
        fontSize: null,
        locked: true
      };
      const variable = { id: 'v1', name: 'nom', label: 'Nom', type: 'text' as const };
      const saved = await library.saveContent(made.id, 1, { zones: [zone], variables: [variable] });
      expect(latestVersion(saved)).toMatchObject({ zones: [zone], variables: [variable] });
      expect(saved.updatedAt).not.toBe(made.updatedAt);
      expect(await store.find(made.id)).toEqual(saved);
    });

    it('leaves the earlier versions alone', async () => {
      const { library, store } = await setup();
      const made = await library.create('Feuille', await source('a'));
      await library.addVersion(made.id, await source('b'));
      await expect(library.saveContent(made.id, 1, { zones: [], variables: [] })).rejects.toThrow(
        /latest/
      );
      const saved = await library.saveContent(made.id, 2, {
        zones: [],
        variables: [{ id: 'v1', name: 'pv', label: '', type: 'number' }]
      });
      expect(saved.versions).toHaveLength(2);
      expect((await store.find(made.id))?.versions[0]?.variables).toEqual([]);
    });

    it('refuses what is not a valid version, and a template that is gone', async () => {
      const { library, store } = await setup();
      const made = await library.create('Feuille', await source('a'));
      const outside = {
        id: 'z1',
        page: 0,
        rect: { x: 900, y: 10, width: 50, height: 20 },
        kind: 'text' as const,
        variable: null,
        label: '',
        align: 'left' as const,
        fontSize: null,
        locked: false
      };
      await expect(
        library.saveContent(made.id, 1, { zones: [outside], variables: [] })
      ).rejects.toThrow();
      expect(latestVersion((await store.find(made.id))!).zones).toEqual([]);
      await expect(library.saveContent('nobody', 1, { zones: [], variables: [] })).rejects.toThrow(
        /no longer exists/
      );
    });

    it('says when the version vanished between the read and the write', async () => {
      const { library, store } = await setup();
      const made = await library.create('Feuille', await source('a'));
      vi.spyOn(store, 'updateVersion').mockResolvedValueOnce(false);
      await expect(library.saveContent(made.id, 1, { zones: [], variables: [] })).rejects.toThrow(
        /version no longer exists/
      );
    });
  });

  describe('versions a sheet was made on', () => {
    it('refuses to change a version once it is marked, and changes nothing', async () => {
      const { library, store } = await setup();
      const made = await library.create('Feuille', await source('a'));
      await library.lockVersion(made.id, 1);
      await expect(
        library.saveContent(made.id, 1, {
          zones: [],
          variables: [{ id: 'v1', name: 'pv', label: '', type: 'number' }]
        })
      ).rejects.toBeInstanceOf(VersionLockedError);
      expect(latestVersion((await store.find(made.id))!).variables).toEqual([]);
    });

    it('edits the template as it is while no sheet stands on its latest version', async () => {
      const { library, files } = await setup();
      const made = await library.create('Feuille', await source('a'));
      await library.lockVersion('other', 1);
      files.read.mockClear();
      const { template, added } = await library.editable(made.id);
      expect(added).toBe(false);
      expect(template).toEqual(made);
      expect(files.read).not.toHaveBeenCalled();
    });

    it('makes a new version on the same PDF, with its zones, when a sheet stands on the latest', async () => {
      const { library, store, disk } = await setup();
      const made = await library.create('Feuille', await source('a'));
      const zone = {
        id: 'z1',
        page: 0,
        rect: { x: 10, y: 10, width: 50, height: 20 },
        kind: 'text' as const,
        variable: 'v1',
        label: 'Nom',
        align: 'left' as const,
        fontSize: null,
        locked: false
      };
      const variable = { id: 'v1', name: 'nom', label: 'Nom', type: 'text' as const };
      await library.saveContent(made.id, 1, { zones: [zone], variables: [variable] });
      await library.lockVersion(made.id, 1);

      const { template, added } = await library.editable(made.id);
      expect(added).toBe(true);
      expect(template.versions.map((version) => version.number)).toEqual([1, 2]);
      expect(latestVersion(template)).toMatchObject({ zones: [zone], variables: [variable] });
      // The same PDF, the same copy.
      expect(latestVersion(template).pdf.file).toBe(made.versions[0]!.pdf.file);
      expect([...disk.keys()]).toHaveLength(1);
      expect(await store.find(made.id)).toEqual(template);
      // The new one is free to be edited, the old one is not.
      await library.saveContent(made.id, 2, { zones: [], variables: [] });
      await expect(library.saveContent(made.id, 1, { zones: [], variables: [] })).rejects.toThrow();
      // And asking again does not make another.
      expect((await library.editable(made.id)).added).toBe(false);
    });

    it('does not make a version of a PDF it cannot read, or of a template that is gone', async () => {
      const { library, disk } = await setup();
      const made = await library.create('Feuille', await source('a'));
      await library.lockVersion(made.id, 1);
      disk.clear();
      await expect(library.editable(made.id)).rejects.toBeInstanceOf(SheetFileError);
      await expect(library.editable('nobody')).rejects.toThrow(/no longer exists/);
    });
  });

  it('makes a template from a pack and the very PDF it is for, zones and variables kept', async () => {
    const { library } = await setup();
    const original = await library.create('Fiche', await source('a'));
    const pack = packOf(
      await library.saveContent(original.id, 1, {
        zones: [
          {
            id: 'z1',
            page: 0,
            rect: { x: 10, y: 10, width: 100, height: 20 },
            kind: 'text',
            variable: 'v1',
            label: 'Nom',
            align: 'left',
            fontSize: null,
            locked: false
          }
        ],
        variables: [{ id: 'v1', name: 'nom', label: 'Nom', type: 'text' }]
      })
    );
    // Another person, another library: the pack and the file are all they have.
    const other = await setup();
    const made = await other.library.createFromPack(pack, await source('a', 'Renamed.pdf'));
    expect(made).toMatchObject({ name: 'Fiche', versions: [{ number: 1 }] });
    expect(latestVersion(made).zones).toEqual(pack.zones);
    expect(latestVersion(made).variables).toEqual(pack.variables);
    expect(latestVersion(made).pdf).toMatchObject({ name: 'Renamed.pdf', hash: pack.pdf.hash });
    expect(await other.store.find(made.id)).toEqual(made);
    expect(await other.library.read(latestVersion(made).pdf)).toEqual(bytesOf('a'));
    expect(other.disk.size).toBe(1);
  });

  it('refuses a PDF that is not the one the pack was made for, and keeps nothing', async () => {
    const { library, files, store } = await setup();
    const pack = packOf(await library.create('Fiche', await source('a')));
    files.keep.mockClear();
    const refused = await library.createFromPack(pack, await source('b')).then(
      () => undefined,
      (error: unknown) => error
    );
    expect(refused).toBeInstanceOf(PackError);
    expect((refused as PackError).code).toBe('hash');
    expect(files.keep).not.toHaveBeenCalled();
    expect(await store.list()).toHaveLength(1);
  });

  it('refuses a pack whose zones do not fit the pages of the PDF, and a blank name', async () => {
    const { library, files } = await setup();
    const pack = packOf(await library.create('Fiche', await source('a')));
    const wide = {
      ...pack,
      zones: [
        {
          id: 'z',
          page: 3,
          rect: { x: 0, y: 0, width: 5, height: 5 },
          kind: 'text' as const,
          variable: null,
          label: '',
          align: 'left' as const,
          fontSize: null,
          locked: false
        }
      ]
    };
    files.keep.mockClear();
    await expect(library.createFromPack(wide, await source('a'))).rejects.toThrow(PackError);
    await expect(
      library.createFromPack({ ...pack, name: '  ' }, await source('a'))
    ).rejects.toThrow(/name/);
    expect(files.keep).not.toHaveBeenCalled();
  });
});
