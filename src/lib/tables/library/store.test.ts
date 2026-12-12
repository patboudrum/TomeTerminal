import { describe, expect, it, vi } from 'vitest';
import { LIBRARY_MIGRATIONS } from '$lib/storage/library-schema';
import { migrate } from '$lib/storage/migrations';
import { nodeDatabase } from '$lib/storage/testing/node-database';
import { KINDS } from '$lib/trash/kinds';
import { createTrash } from '$lib/trash/trash';
import { fromDraft, newDraft, type StoredTable } from './draft';
import { createTableStore, TABLE_KIND, tableTrashKind } from './store';

async function setup() {
  const db = nodeDatabase();
  await migrate(db, LIBRARY_MIGRATIONS);
  const open = async () => db;
  return { db, store: createTableStore(open), trash: createTrash(open, KINDS) };
}

function table(name: string, folder = ''): StoredTable {
  const draft = newDraft();
  draft.entries[0]!.text = 'Résultat';
  return fromDraft({ ...draft, name, folder, tags: 'a, b' });
}

describe('table store', () => {
  it('keeps, changes and removes tables', async () => {
    const { store } = await setup();
    const made = table('Météo');
    await store.insert(made);
    expect(await store.list()).toEqual([made]);

    const changed = { ...made, favorite: true, folder: 'Voyage', tags: [] };
    await store.update(changed);
    expect(await store.find(made.table.id)).toEqual(changed);

    await store.remove(made.table.id);
    expect(await store.find(made.table.id)).toBeUndefined();
  });

  it('does not bring back a removed table by updating it', async () => {
    const { store } = await setup();
    await store.update(table('Fantôme'));
    expect(await store.list()).toEqual([]);
  });

  it('moves several tables to a folder', async () => {
    const { store } = await setup();
    const tables = [table('a', 'x'), table('b', 'x'), table('c', 'x')];
    for (const stored of tables) await store.insert(stored);
    await store.moveToFolder([tables[0]!.table.id, tables[1]!.table.id], 'y');
    expect((await store.list()).map((stored) => stored.folder).sort()).toEqual(['x', 'y', 'y']);
  });

  it('hides an unreadable row without losing it', async () => {
    const { db, store } = await setup();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const made = table('Météo');
    await store.insert(made);
    await db.batch([{ sql: `UPDATE random_tables SET definition = '{"format":2}'` }]);
    expect(await store.list()).toEqual([]);
    expect(await db.query('SELECT id FROM random_tables')).toHaveLength(1);
    vi.restoreAllMocks();
  });

  it('goes to the trash and comes back unchanged', async () => {
    const { store, trash } = await setup();
    const made = { ...table('Météo', 'Voyage'), favorite: true };
    await store.insert(made);
    const id = await trash.move({ kind: TABLE_KIND, label: made.table.name, payload: made });
    expect(await store.list()).toEqual([]);

    await trash.restore(id);
    expect(await store.list()).toEqual([made]);
  });

  it.each([null, {}, { ...table('x'), tags: [1] }, { ...table('x'), table: {} }])(
    'refuses the payload %j',
    (payload) => {
      expect(() => tableTrashKind.restore(payload)).toThrow();
      expect(() => tableTrashKind.remove(payload)).toThrow();
    }
  );
});
