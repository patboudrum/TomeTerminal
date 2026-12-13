import { describe, expect, it } from 'vitest';
import { CAMPAIGN_MIGRATIONS } from '$lib/storage/campaign-schema';
import { LIBRARY_MIGRATIONS } from '$lib/storage/library-schema';
import { migrate } from '$lib/storage/migrations';
import { nodeDatabase } from '$lib/storage/testing/node-database';
import { createTrashes } from '$lib/trash/several';
import { createTrash, type TrashKinds } from '$lib/trash/trash';
import { newCampaignDraft, newStoryDraft, toCampaign, toStoryItem } from './draft';
import { createCampaignStore } from './store';
import { CAMPAIGN_KIND, campaignTrashKind, storyTrashKind } from './trash-kinds';
import type { Level, StoryNode } from './types';

/** A data folder in memory: one database per campaign, as on disk. */
async function setup() {
  const library = nodeDatabase();
  await migrate(library, LIBRARY_MIGRATIONS);
  const files = new Map<string, ReturnType<typeof nodeDatabase>>();
  const store = createCampaignStore({
    library: async () => library,
    async database(id) {
      let db = files.get(id);
      if (!db) files.set(id, (db = nodeDatabase()));
      await migrate(db, CAMPAIGN_MIGRATIONS);
      return db;
    },
    folders: async () => [...files.keys()]
  });
  const kinds: TrashKinds = {
    [CAMPAIGN_KIND]: campaignTrashKind(async (id) => void files.delete(id)),
    scenario: storyTrashKind('scenario'),
    session: storyTrashKind('session'),
    scene: storyTrashKind('scene')
  };
  let tick = 0;
  const trashOf = (campaign?: string) =>
    createTrash(
      campaign ? () => store.open(campaign) : async () => library,
      kinds,
      () => new Date(Date.UTC(2026, 11, 13, 0, 0, tick++))
    );
  return { library, files, store, trashOf, trashes: createTrashes(store.ids, trashOf) };
}

type Setup = Awaited<ReturnType<typeof setup>>;

async function campaign({ store }: Setup, name: string, createdAt = '2026-12-13') {
  const made = { ...toCampaign({ ...newCampaignDraft('en'), name }), createdAt };
  await store.save(made);
  return made;
}

const item = (name: string, level: Level = 'scenario', parentId = '') =>
  toStoryItem({ ...newStoryDraft(level, 'c', parentId), name });

/** A scenario with one session holding two scenes. */
async function story({ store }: Setup, campaignId: string) {
  const act = await store.add(campaignId, 'scenario', item('act'));
  const night = await store.add(campaignId, 'session', item('night', 'session', act.id));
  const quay = await store.add(campaignId, 'scene', item('quay', 'scene', night.id));
  const inn = await store.add(campaignId, 'scene', item('inn', 'scene', night.id));
  return { act, night, quay, inn };
}

const outline = (nodes: readonly StoryNode[]): unknown[] =>
  nodes.map((node) => (node.children.length ? [node.name, outline(node.children)] : node.name));

const deletion = ({ id, name }: { id: string; name: string }) => ({
  kind: CAMPAIGN_KIND,
  label: name,
  payload: { id, name }
});

const titles = async ({ store }: Setup) =>
  (await store.list()).campaigns.map((c) => [c.name, outline(c.scenarios)]);

describe('campaign store', () => {
  it('lists the campaigns in the order of their creation', async () => {
    const s = await setup();
    await campaign(s, 'second', '2026-12-13');
    const first = await campaign(s, 'first', '2026-12-12');
    expect(await titles(s)).toEqual([
      ['first', []],
      ['second', []]
    ]);
    expect(await s.store.find(first.id)).toEqual(first);
  });

  it('takes the folder name as identifier', async () => {
    const s = await setup();
    const made = await campaign(s, 'a');
    s.files.set('copy', s.files.get(made.id)!);
    expect((await s.store.list()).campaigns.map((c) => c.id).sort()).toEqual(
      [made.id, 'copy'].sort()
    );
  });

  it('leaves out a folder without a definition, and counts the unreadable ones', async () => {
    const s = await setup();
    const made = await campaign(s, 'a');
    await s.files.get(made.id)!.batch([{ sql: "UPDATE meta SET value = '{}'" }]);
    s.files.set('blank', nodeDatabase());
    const newer = nodeDatabase();
    await newer.batch([{ sql: 'PRAGMA user_version = 99' }]);
    s.files.set('newer', newer);
    expect(await s.store.list()).toEqual({ campaigns: [], unreadable: 2 });
  });

  it('fills in what an incomplete definition lacks', async () => {
    const s = await setup();
    const made = await campaign(s, 'a');
    await s.files.get(made.id)!.batch([{ sql: `UPDATE meta SET value = '{"name":"b"}'` }]);
    expect(await s.store.find(made.id)).toMatchObject({ name: 'b', genre: '', language: '' });
  });

  it('never creates a folder by reading or changing a campaign that is gone', async () => {
    const s = await setup();
    expect(await s.store.find('gone')).toBeUndefined();
    await expect(s.store.open('gone')).rejects.toThrow('No such campaign');
    await expect(s.store.add('gone', 'scenario', item('x'))).rejects.toThrow();
    expect(s.files.size).toBe(0);
  });

  it('adds, renames, reorders and removes among siblings', async () => {
    const s = await setup();
    const { id } = await campaign(s, 'c');
    const [a, b, c] = [
      await s.store.add(id, 'scenario', item('a')),
      await s.store.add(id, 'scenario', item('b')),
      await s.store.add(id, 'scenario', item('c'))
    ];
    expect([a.position, b.position, c.position]).toEqual([0, 1, 2]);

    await s.store.move(id, 'scenario', c.id, -1);
    expect(await titles(s)).toEqual([['c', ['a', 'c', 'b']]]);
    // Nothing at either end, or for an item that is gone.
    await s.store.move(id, 'scenario', a.id, -1);
    await s.store.move(id, 'scenario', b.id, 1);
    await s.store.move(id, 'scenario', 'gone', 1);
    expect(await titles(s)).toEqual([['c', ['a', 'c', 'b']]]);

    await s.store.update(id, 'scenario', { ...a, name: 'A', summary: 's' });
    const renamed = { ...a, name: 'A', summary: 's', children: [] };
    expect(await s.store.findItem(id, 'scenario', a.id)).toEqual(renamed);
    await s.store.remove(id, 'scenario', a.id);
    expect(await s.store.findItem(id, 'scenario', a.id)).toBeUndefined();
    await s.store.insert(id, 'scenario', a);
    expect(await titles(s)).toEqual([['c', ['a', 'c', 'b']]]);
  });

  it('ranks and moves sessions and scenes within their parent only', async () => {
    const s = await setup();
    const { id } = await campaign(s, 'c');
    const { act, inn } = await story(s, id);
    const other = await s.store.add(id, 'session', item('dawn', 'session', act.id));
    const lone = await s.store.add(id, 'scene', item('road', 'scene', other.id));
    expect([other.position, lone.position]).toEqual([1, 0]);
    await s.store.move(id, 'scene', inn.id, -1);
    await s.store.move(id, 'scene', lone.id, -1);
    const sessions = [
      ['night', ['inn', 'quay']],
      ['dawn', ['road']]
    ];
    expect(await titles(s)).toEqual([['c', [['act', sessions]]]]);
    expect((await s.store.findItem(id, 'scene', lone.id))?.parentId).toBe(other.id);
  });

  it('refuses an orphan, and removing what still holds something', async () => {
    const s = await setup();
    const { id } = await campaign(s, 'c');
    const { act, night } = await story(s, id);
    await expect(s.store.add(id, 'scene', item('x', 'scene', 'gone'))).rejects.toThrow();
    await expect(s.store.remove(id, 'scenario', act.id)).rejects.toThrow();
    await expect(s.store.remove(id, 'session', night.id)).rejects.toThrow();
    expect((await s.store.findItem(id, 'session', night.id))?.children).toHaveLength(2);
  });

  it('remembers the scene being played in the campaign itself', async () => {
    const s = await setup();
    const { id } = await campaign(s, 'c');
    const { quay } = await story(s, id);
    expect((await s.store.list()).campaigns[0]?.currentSceneId).toBe('');
    await s.store.setCurrentScene(id, quay.id);
    expect((await s.store.list()).campaigns[0]?.currentSceneId).toBe(quay.id);
  });
});

describe('campaign trash', () => {
  it('hides a deleted campaign, and brings it back whole', async () => {
    const s = await setup();
    const made = await campaign(s, 'c');
    await s.store.add(made.id, 'scenario', item('a'));
    const id = await s.trashOf().move(deletion(made));
    expect(await titles(s)).toEqual([]);
    expect(s.files.has(made.id)).toBe(true);

    await s.trashOf().restore(id);
    expect(await titles(s)).toEqual([['c', ['a']]]);
  });

  it('erases the folder only when the deletion is made permanent', async () => {
    const s = await setup();
    const made = await campaign(s, 'c');
    const id = await s.trashOf().move(deletion(made));
    await s.trashOf().purge(id);
    expect(s.files.size).toBe(0);
    expect(await s.library.query('SELECT * FROM deleted_campaigns')).toEqual([]);
    expect(await s.trashOf().list()).toEqual([]);
    expect(campaignTrashKind(async () => {}).scopeOf!({ id: 'x' })).toBe('x');
  });

  it('keeps the entry when the folder cannot be erased', async () => {
    const s = await setup();
    const made = await campaign(s, 'c');
    const trash = createTrash(async () => s.library, {
      [CAMPAIGN_KIND]: campaignTrashKind(async () => {
        throw new Error('locked');
      })
    });
    const id = await trash.move(deletion(made));
    await expect(trash.purge(id)).rejects.toThrow('locked');
    await expect(trash.empty()).rejects.toThrow('locked');
    expect(await trash.list()).toHaveLength(1);
    expect(await titles(s)).toEqual([]);
  });

  /** As the service does it: the item read with everything under it. */
  async function toTrash(s: Setup, campaignId: string, level: Level, id: string) {
    const found = (await s.store.findItem(campaignId, level, id))!;
    return s.trashOf(campaignId).move({ kind: level, label: found.name, payload: found });
  }

  const whole = [['c', [['act', [['night', ['quay', 'inn']]]]]]];

  it.each(['scenario', 'session', 'scene'] as const)(
    'takes a %s away with what it holds, and brings all of it back',
    async (level) => {
      const s = await setup();
      const { id } = await campaign(s, 'c');
      const made = await story(s, id);
      const chosen = { scenario: made.act, session: made.night, scene: made.quay }[level];
      const entry = await toTrash(s, id, level, chosen.id);
      expect(await titles(s)).not.toEqual(whole);
      await s.trashOf(id).restore(entry);
      expect(await titles(s)).toEqual(whole);
    }
  );

  it('restores what held an item before the item', async () => {
    const s = await setup();
    const { id } = await campaign(s, 'c');
    const { night, quay } = await story(s, id);
    const scene = await toTrash(s, id, 'scene', quay.id);
    const session = await toTrash(s, id, 'session', night.id);
    await expect(s.trashOf(id).restore(scene)).rejects.toThrow(/foreign key/i);
    await s.trashOf(id).restore(session);
    await s.trashOf(id).restore(scene);
    expect(await titles(s)).toEqual(whole);
  });

  it('drops the entries that a permanent deletion leaves without a home', async () => {
    const s = await setup();
    const { id } = await campaign(s, 'c');
    const { act, night, quay } = await story(s, id);
    await toTrash(s, id, 'scene', quay.id);
    await toTrash(s, id, 'session', night.id);
    const top = await toTrash(s, id, 'scenario', act.id);
    const kept = await s.store.add(id, 'scenario', item('kept'));
    await toTrash(s, id, 'scenario', kept.id);
    await s.trashOf(id).purge(top);
    expect((await s.trashOf(id).list()).map((entry) => entry.label)).toEqual(['kept']);
  });

  it('empties a trash whose entries depend on each other', async () => {
    const s = await setup();
    const { id } = await campaign(s, 'c');
    const { night, quay } = await story(s, id);
    await toTrash(s, id, 'scene', quay.id);
    await toTrash(s, id, 'session', night.id);
    await s.trashOf(id).empty();
    expect(await s.trashOf(id).list()).toEqual([]);
  });

  it('still restores a scenario deleted before sessions existed', async () => {
    const s = await setup();
    const { id } = await campaign(s, 'c');
    const payload = { id: 'old', name: 'old', summary: '', position: 0, createdAt: '2026' };
    await s.store.insert(id, 'scenario', { ...payload, parentId: '' });
    const entry = await s.trashOf(id).move({ kind: 'scenario', label: 'old', payload });
    await s.trashOf(id).restore(entry);
    expect(await titles(s)).toEqual([['c', ['old']]]);
  });

  it('refuses payloads it did not make', () => {
    const good = { id: 'a', name: 'n', summary: '', position: 0, createdAt: 'd' };
    for (const payload of [null, {}, { id: 'a', name: 'n' }, { ...good, children: 'x' }]) {
      expect(() => storyTrashKind('scenario').restore(payload)).toThrow(/payload/);
    }
    // A session needs its parent; a scene holds nothing.
    expect(() => storyTrashKind('session').restore(good)).toThrow(/payload/);
    const full = { ...good, parentId: 'p', children: [good] };
    expect(() => storyTrashKind('scene').restore(full)).toThrow(/payload/);
    expect(() => campaignTrashKind(async () => {}).remove({})).toThrow(/payload/);
  });
});

describe('several trashes', () => {
  async function filled() {
    const s = await setup();
    const kept = await campaign(s, 'kept');
    const gone = await campaign(s, 'gone');
    const a = await s.store.add(kept.id, 'scenario', item('a'));
    const b = await s.store.add(gone.id, 'scenario', item('b'));
    await s.trashOf(kept.id).move({ kind: 'scenario', label: 'a', payload: a });
    await s.trashOf(gone.id).move({ kind: 'scenario', label: 'b', payload: b });
    await s.trashOf().move(deletion(gone));
    return { ...s, kept, gone };
  }

  it('lists them as one, latest first, without the contents of deleted campaigns', async () => {
    const s = await filled();
    const entries = await s.trashes.list();
    expect(entries.map((e) => [e.label, e.campaign])).toEqual([
      ['gone', undefined],
      ['a', s.kept.id]
    ]);
  });

  it('empties them all', async () => {
    const s = await filled();
    await s.trashes.empty(await s.trashes.list());
    expect(await s.trashes.list()).toEqual([]);
    expect([...s.files.keys()]).toEqual([s.kept.id]);
  });

  it('leaves out a campaign that cannot be read', async () => {
    const s = await filled();
    await s.files.get(s.kept.id)!.batch([{ sql: 'DROP TABLE trash' }]);
    expect((await s.trashes.list()).map((e) => e.label)).toEqual(['gone']);
  });
});
