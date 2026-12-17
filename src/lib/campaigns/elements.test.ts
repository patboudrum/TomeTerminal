import { describe, expect, it } from 'vitest';
import { createSceneStore, fromDraft } from '$lib/oracles/scene/store';
import { CAMPAIGN_MIGRATIONS } from '$lib/storage/campaign-schema';
import { LIBRARY_MIGRATIONS } from '$lib/storage/library-schema';
import { migrate } from '$lib/storage/migrations';
import { nodeDatabase } from '$lib/storage/testing/node-database';
import { KINDS } from '$lib/trash/kinds';
import { createTrash } from '$lib/trash/trash';
import { editElementDraft, newElementDraft, toElement, type ElementDraft } from './draft';
import {
  elementFromSceneItem,
  elementTrashKind,
  sceneItemsOf,
  sortElements,
  toElement as toElementRow
} from './elements';
import { createCampaignStore } from './store';
import { ELEMENT_KINDS, ELEMENT_LIMITS, type CampaignElement, type ElementKind } from './types';

async function setup() {
  const library = nodeDatabase();
  await migrate(library, LIBRARY_MIGRATIONS);
  const db = nodeDatabase();
  await migrate(db, CAMPAIGN_MIGRATIONS);
  const store = createCampaignStore({
    library: async () => library,
    database: async () => db,
    folders: async () => ['c']
  });
  await store.save({
    id: 'c',
    name: 'Terres',
    genre: '',
    system: '',
    language: 'fr-CA',
    skin: '',
    aiPrompt: '',
    createdAt: '2026-12-13'
  });
  const loaded = async () => (await store.list()).campaigns[0]!;
  return { db, library, store, loaded, trash: createTrash(async () => db, KINDS) };
}

/** The `rank`th element made. */
function element(
  kind: ElementKind,
  name: string,
  rank = 0,
  change: Partial<CampaignElement> = {}
): CampaignElement {
  const made = toElement({ ...newElementDraft('c', kind), name });
  return { ...made, createdAt: `2026-12-13T00:00:0${rank}Z`, ...change };
}

const draft = (change: Partial<ElementDraft>): ElementDraft => ({
  ...newElementDraft('c', 'character'),
  ...change
});

describe('element drafts', () => {
  it('trims what was typed, and starts in play', () => {
    expect(toElement(draft({ name: ' Marta ', description: ' x ', player: true }))).toMatchObject({
      name: 'Marta',
      description: 'x',
      active: true,
      player: true
    });
  });

  it('lets only a character be the player’s', () => {
    expect(toElement({ ...newElementDraft('c', 'item'), name: 'n', player: true }).player).toBe(
      false
    );
  });

  it('gives a level to clocks and gauges only, and refuses one out of bounds', () => {
    const clock = { ...newElementDraft('c', 'clock'), name: 'n' };
    expect(toElement(clock)).toMatchObject({ value: 0, size: 6 });
    expect(toElement({ ...newElementDraft('c', 'gauge'), name: 'n' }).size).toBe(10);
    expect(toElement(draft({ name: 'n', value: 3, size: 8 }))).toMatchObject({ value: 0, size: 0 });
    expect(() => toElement({ ...clock, value: 7 })).toThrow();
    expect(() => toElement({ ...clock, size: null })).toThrow();
  });

  it('keeps the kind, state and date of the element changed', () => {
    const before = element('thread', 'a', 1, { active: false });
    const edit = editElementDraft('c', before);
    expect(edit).toMatchObject({ id: before.id, isNew: false, kind: 'thread' });
    expect(toElement({ ...edit, kind: 'note', name: 'b' }, before)).toEqual({
      ...before,
      name: 'b',
      formerNames: ['a']
    });
  });

  it('refuses a missing name or a text too long', () => {
    expect(() => toElement(draft({ name: ' ' }))).toThrow();
    const description = 'a'.repeat(ELEMENT_LIMITS.description + 1);
    expect(() => toElement(draft({ name: 'n', description }))).toThrow();
  });
});

describe('element lists', () => {
  const all = [
    element('thread', 'Zoé disparue', 1),
    element('thread', 'ancien', 2, { active: false }),
    element('thread', 'Étrange lettre', 3),
    element('character', 'Marta', 4),
    element('character', 'Moi', 5, { player: true }),
    element('location', 'Quai', 6)
  ];

  it('reads what is in play first, then by name', () => {
    const threads = all.filter((e) => e.kind === 'thread');
    expect(sortElements(threads, 'fr-CA').map((e) => e.name)).toEqual([
      'Étrange lettre',
      'Zoé disparue',
      'ancien'
    ]);
  });

  it('gives the oracle the threads and the characters it plays, in order of addition', () => {
    expect(sceneItemsOf(all).map((item) => [item.kind, item.name, item.active])).toEqual([
      ['thread', 'Zoé disparue', true],
      ['thread', 'Étrange lettre', true],
      ['character', 'Marta', true],
      ['thread', 'ancien', false]
    ]);
  });
});

describe('element store', () => {
  it('keeps every kind, and leaves out one it does not know', async () => {
    const { db, store, loaded } = await setup();
    for (const [rank, kind] of ELEMENT_KINDS.entries()) {
      await store.insertElement('c', element(kind, kind, rank));
    }
    await db.batch([
      {
        sql: `INSERT INTO elements (id, kind, name, description, active, player, created_at)
          VALUES ('x', 'spell', 'n', '', 1, 0, '2030')`
      }
    ]);
    expect((await loaded()).elements.map((e) => e.kind)).toEqual([...ELEMENT_KINDS]);
    expect(await store.findElement('c', 'x')).toBeUndefined();
  });

  it('changes an element without reopening it', async () => {
    const { store } = await setup();
    const made = element('character', 'a');
    await store.insertElement('c', made);
    await store.setElementActive('c', made.id, false);
    await store.updateElement('c', { ...made, name: 'b', description: 'd', player: true });
    expect(await store.findElement('c', made.id)).toEqual({
      ...made,
      name: 'b',
      description: 'd',
      player: true,
      active: false
    });
  });

  it('keeps the level and size of a clock', async () => {
    const { store } = await setup();
    const made = element('clock', 'a');
    await store.insertElement('c', made);
    await store.setElementValue('c', made.id, 2);
    expect(await store.findElement('c', made.id)).toEqual({ ...made, value: 2 });
    await store.updateElement('c', { ...made, value: 1, size: 4 });
    expect(await store.findElement('c', made.id)).toEqual({ ...made, value: 1, size: 4 });
  });

  it('restores an entry made before clocks and gauges', async () => {
    const { db, loaded, trash } = await setup();
    const { value, size, ...old } = element('note', 'a');
    const id = 'before';
    await db.batch([
      {
        sql: "INSERT INTO trash VALUES (?, 'note', 'a', ?, '2026-12-13')",
        params: [id, JSON.stringify(old)]
      }
    ]);
    await trash.restore(id);
    expect((await loaded()).elements).toEqual([{ ...old, value, size }]);
  });

  it('keeps the tension of the campaign', async () => {
    const { store, loaded } = await setup();
    expect((await loaded()).tension).toBe(0);
    await store.setTension('c', 3);
    expect((await loaded()).tension).toBe(3);
  });

  it('takes an element to the trash of the campaign and back', async () => {
    const { store, loaded, trash } = await setup();
    const made = element('faction', 'a');
    await store.insertElement('c', made);
    const id = await trash.move({ kind: 'faction', label: 'a', payload: made });
    expect((await loaded()).elements).toEqual([]);
    await trash.restore(id);
    expect((await loaded()).elements).toEqual([made]);
  });

  it('refuses a payload it did not make', () => {
    const made = element('note', 'a');
    for (const payload of [null, { ...made, kind: 'spell' }, { ...made, active: 1 }]) {
      expect(() => elementTrashKind.restore(payload)).toThrow(/payload/);
    }
  });
});

describe('joining a campaign', () => {
  it('moves the free lists over and back, without doubling', async () => {
    const { library, store, loaded } = await setup();
    const free = createSceneStore(async () => library);
    const thread = fromDraft({ kind: 'thread', name: 'fil' });
    const gone = { ...fromDraft({ kind: 'character', name: 'parti' }), active: false };
    await free.insert(thread);
    await free.insert(gone);
    const moved = await free.list();
    const ids = moved.map((item) => item.id);

    const elements = moved.map(elementFromSceneItem);
    await store.adoptElements('c', elements);
    await store.adoptElements('c', elements);
    await free.removeAll(ids);
    expect(await free.list()).toEqual([]);
    expect(sceneItemsOf((await loaded()).elements)).toEqual(moved);

    await free.insertAll(moved);
    await free.insertAll(moved);
    await store.removeElements('c', ids);
    expect(await free.list()).toEqual(moved);
    expect((await loaded()).elements).toEqual([]);
  });
});

describe('former names', () => {
  it('are written with the element and come back from the trash', async () => {
    const { store } = await setup();
    const renamed = element('character', 'Maren', 1, { formerNames: ['Inconnu'] });
    await store.insertElement('c', renamed);
    expect((await store.findElement('c', renamed.id))?.formerNames).toEqual(['Inconnu']);
    await store.updateElement('c', { ...renamed, formerNames: ['Inconnu', 'Marne'] });
    expect((await store.findElement('c', renamed.id))?.formerNames).toEqual(['Inconnu', 'Marne']);
  });

  it('are none for what was deleted before they were kept', () => {
    const { formerNames, ...old } = element('location', 'Quai', 1);
    expect(formerNames).toEqual([]);
    const [statement] = elementTrashKind.restore(old);
    expect(statement!.params).toContain('[]');
  });

  it('do not hide an element when they cannot be read', () => {
    const row = { id: 'i', kind: 'note', name: 'n', former_names: 'oops' };
    expect(toElementRow(row)?.formerNames).toEqual([]);
  });
});
