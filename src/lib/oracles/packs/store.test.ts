import { describe, expect, it } from 'vitest';
import { LIBRARY_MIGRATIONS } from '$lib/storage/library-schema';
import { migrate } from '$lib/storage/migrations';
import { nodeDatabase } from '$lib/storage/testing/node-database';
import { KINDS } from '$lib/trash/kinds';
import { createTrash } from '$lib/trash/trash';
import { parsePack } from '../pack';
import { createPackStore, PACK_KIND, packTrashKind, toKeep, type StoredPack } from './store';

async function setup() {
  const db = nodeDatabase();
  await migrate(db, LIBRARY_MIGRATIONS);
  const open = async () => db;
  return { db, store: createPackStore(open), trash: createTrash(open, KINDS) };
}

const stored = (id: string, name = id, day = 1): StoredPack => ({
  pack: parsePack({
    format: 1,
    id,
    name,
    language: 'en',
    generators: [{ id: 'g', name: 'G', columns: [{ name: 'C', entries: ['x'] }] }]
  }),
  importedAt: `2026-12-0${day}`
});

describe('toKeep', () => {
  it('dates a new pack, and keeps the date of the one it replaces', () => {
    const { pack } = stored('a');
    expect(Date.parse(toKeep(pack).importedAt)).not.toBeNaN();
    expect(toKeep(pack, stored('a', 'a', 3)).importedAt).toBe('2026-12-03');
  });
});

describe('pack store', () => {
  it('lists the packs in the order of import, and replaces one of the same id', async () => {
    const { store } = await setup();
    await store.put(stored('b', 'b', 1));
    await store.put(stored('a', 'a', 2));
    await store.put(stored('b', 'renamed', 1));
    expect((await store.list()).map(({ pack }) => pack.name)).toEqual(['renamed', 'a']);
    expect(await store.find('a')).toEqual(stored('a', 'a', 2));
    expect(await store.find('z')).toBeUndefined();
  });

  it('leaves out a pack it cannot read, without deleting it', async () => {
    const { db, store } = await setup();
    await db.batch([{ sql: "INSERT INTO oracle_packs VALUES ('x', '{}', '2026-12-12')" }]);
    expect(await store.list()).toEqual([]);
    expect(await store.find('x')).toBeUndefined();
    expect(await db.query('SELECT id FROM oracle_packs')).toHaveLength(1);
  });

  it('removes a pack, to the trash and back', async () => {
    const { store, trash } = await setup();
    const pack = stored('a');
    await store.put(pack);
    await store.remove('a');
    expect(await store.list()).toEqual([]);

    await store.put(pack);
    const id = await trash.move({ kind: PACK_KIND, label: 'a', payload: pack });
    expect(await store.list()).toEqual([]);
    await trash.restore(id);
    expect(await store.list()).toEqual([pack]);
  });

  it('does not restore over a pack imported since', async () => {
    const { store, trash } = await setup();
    await store.put(stored('a', 'old'));
    const id = await trash.move({ kind: PACK_KIND, label: 'old', payload: stored('a', 'old') });
    await store.put(stored('a', 'new'));
    await expect(trash.restore(id)).rejects.toThrow();
    expect((await store.find('a'))?.pack.name).toBe('new');
    expect(await trash.list()).toHaveLength(1);
  });

  it('refuses a payload it did not make', () => {
    for (const payload of [null, { pack: stored('a').pack }, { importedAt: 'x', pack: {} }]) {
      expect(() => packTrashKind.restore(payload)).toThrow();
    }
  });
});
