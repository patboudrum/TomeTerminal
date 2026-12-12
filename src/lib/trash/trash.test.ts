import { describe, expect, it } from 'vitest';
import { LIBRARY_MIGRATIONS } from '$lib/storage/library-schema';
import { migrate } from '$lib/storage/migrations';
import { nodeDatabase } from '$lib/storage/testing/node-database';
import { createTrash, type TrashKinds } from './trash';

// A module owning a table of notes, as a later stage would.
const kinds: TrashKinds = {
  note: {
    remove: (name) => [{ sql: 'DELETE FROM notes WHERE name = ?', params: [String(name)] }],
    restore: (name) => [{ sql: 'INSERT INTO notes (name) VALUES (?)', params: [String(name)] }]
  },
  broken: { remove: () => [{ sql: 'NOT SQL' }], restore: () => [] }
};

async function setup() {
  const db = nodeDatabase();
  await migrate(db, LIBRARY_MIGRATIONS);
  await db.batch([
    { sql: 'CREATE TABLE notes (name TEXT UNIQUE)' },
    { sql: "INSERT INTO notes VALUES ('a'), ('b')" }
  ]);
  let tick = 0;
  const trash = createTrash(
    async () => db,
    kinds,
    () => new Date(Date.UTC(2026, 11, 12, 0, 0, tick++)),
    () => `id-${tick}`
  );
  const notes = async () =>
    (await db.query('SELECT name FROM notes ORDER BY name')).map((row) => row.name);
  const deletion = (name: string) => ({ kind: 'note', label: name, payload: name });
  return { db, trash, notes, deletion };
}

describe('trash', () => {
  it('moves an item to the trash and back', async () => {
    const { trash, notes, deletion } = await setup();
    const id = await trash.move(deletion('a'));
    expect(await notes()).toEqual(['b']);
    expect(await trash.list()).toMatchObject([{ id, kind: 'note', label: 'a', payload: 'a' }]);

    await trash.restore(id);
    expect(await notes()).toEqual(['a', 'b']);
    expect(await trash.list()).toEqual([]);
  });

  it('lists the latest deletion first', async () => {
    const { trash, deletion } = await setup();
    await trash.move(deletion('a'));
    await trash.move(deletion('b'));
    expect((await trash.list()).map((entry) => entry.label)).toEqual(['b', 'a']);
  });

  it('deletes nothing when the removal fails', async () => {
    const { trash, notes, deletion } = await setup();
    await expect(trash.move({ ...deletion('a'), kind: 'broken' })).rejects.toThrow();
    expect(await notes()).toEqual(['a', 'b']);
    expect(await trash.list()).toEqual([]);
  });

  it('keeps the entry when the item cannot be recreated', async () => {
    const { db, trash, deletion } = await setup();
    const id = await trash.move(deletion('a'));
    await db.batch([{ sql: "INSERT INTO notes VALUES ('a')" }]);
    await expect(trash.restore(id)).rejects.toThrow();
    expect(await trash.list()).toHaveLength(1);
  });

  it('refuses to delete an unknown kind, and keeps an entry of one', async () => {
    const { db, trash } = await setup();
    await expect(trash.move({ kind: 'future', label: 'x', payload: {} })).rejects.toThrow('future');

    // Written by a newer version of the application.
    await db.batch([{ sql: "INSERT INTO trash VALUES ('n', 'future', 'x', '{}', '2030')" }]);
    await expect(trash.restore('n')).rejects.toThrow('future');
    expect(await trash.list()).toHaveLength(1);
  });

  it('deletes again under the same identity', async () => {
    const { trash, notes, deletion } = await setup();
    const id = await trash.move(deletion('a'));
    const entry = await trash.restore(id);
    await trash.move(entry, id);
    expect(await notes()).toEqual(['b']);
    expect((await trash.list()).map((e) => e.id)).toEqual([id]);
  });

  it('does not restore twice', async () => {
    const { trash, deletion } = await setup();
    const id = await trash.move(deletion('a'));
    await trash.restore(id);
    await expect(trash.restore(id)).rejects.toThrow('Not in the trash');
  });

  it('purges one entry or all of them', async () => {
    const { trash, notes, deletion } = await setup();
    const first = await trash.move(deletion('a'));
    await trash.move(deletion('b'));
    await trash.purge(first);
    expect(await trash.list()).toHaveLength(1);
    await trash.empty();
    expect(await trash.list()).toEqual([]);
    expect(await notes()).toEqual([]);
  });
});
