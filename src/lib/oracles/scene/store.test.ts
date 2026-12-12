import { describe, expect, it } from 'vitest';
import { LIBRARY_MIGRATIONS } from '$lib/storage/library-schema';
import { migrate } from '$lib/storage/migrations';
import { nodeDatabase } from '$lib/storage/testing/node-database';
import { KINDS } from '$lib/trash/kinds';
import { createTrash } from '$lib/trash/trash';
import { createSceneStore, fromDraft, SCENE_KIND, SCENE_NAME_MAX, sceneTrashKind } from './store';

async function setup() {
  const db = nodeDatabase();
  await migrate(db, LIBRARY_MIGRATIONS);
  const open = async () => db;
  return { db, store: createSceneStore(open), trash: createTrash(open, KINDS) };
}

const thread = (name: string) => fromDraft({ kind: 'thread', name });

describe('scene drafts', () => {
  it('trims the name of a new, active item', () => {
    expect(thread('  Retrouver Marta ')).toMatchObject({ name: 'Retrouver Marta', active: true });
  });

  it('renames an item without moving it to another list', () => {
    const before = { ...thread('a'), active: false };
    const after = fromDraft({ id: before.id, kind: 'character', name: 'b' }, before);
    expect(after).toEqual({ ...before, name: 'b' });
  });

  it('refuses a name that is empty or too long', () => {
    for (const name of ['   ', 'a'.repeat(SCENE_NAME_MAX + 1)]) {
      expect(() => thread(name)).toThrow();
    }
  });
});

describe('scene store', () => {
  it('lists the active items first, then in the order added', async () => {
    const { store } = await setup();
    const [a, b, c] = ['a', 'b', 'c'].map(thread);
    for (const item of [a!, b!, c!]) await store.insert(item);
    await store.update({ ...a!, active: false });
    expect((await store.list()).map((item) => item.name)).toEqual(['b', 'c', 'a']);
    expect(await store.find(a!.id)).toEqual({ ...a, active: false });
  });

  it('leaves out a kind it does not know', async () => {
    const { db, store } = await setup();
    await db.batch([
      { sql: "INSERT INTO scene_items VALUES ('x', 'faction', 'n', 1, '2026-12-12')" }
    ]);
    expect(await store.list()).toEqual([]);
    expect(await store.find('x')).toBeUndefined();
  });

  it('removes an item, to the trash and back', async () => {
    const { store, trash } = await setup();
    const item = thread('a');
    await store.insert(item);
    await store.remove(item.id);
    expect(await store.list()).toEqual([]);

    await store.insert(item);
    const id = await trash.move({ kind: SCENE_KIND, label: item.name, payload: item });
    expect(await store.list()).toEqual([]);
    await trash.restore(id);
    expect(await store.list()).toEqual([item]);
  });

  it('refuses a payload it did not make', () => {
    const item = thread('a');
    for (const payload of [null, { ...item, kind: 'faction' }, { ...item, active: 1 }]) {
      expect(() => sceneTrashKind.restore(payload)).toThrow(/payload/);
    }
  });
});
