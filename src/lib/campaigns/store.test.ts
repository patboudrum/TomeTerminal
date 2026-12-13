import { describe, expect, it } from 'vitest';
import { CAMPAIGN_MIGRATIONS } from '$lib/storage/campaign-schema';
import { LIBRARY_MIGRATIONS } from '$lib/storage/library-schema';
import { migrate } from '$lib/storage/migrations';
import { nodeDatabase } from '$lib/storage/testing/node-database';
import { createTrashes } from '$lib/trash/several';
import { createTrash, type TrashKinds } from '$lib/trash/trash';
import { newCampaignDraft, newScenarioDraft, toCampaign, toScenario } from './draft';
import { createCampaignStore } from './store';
import { CAMPAIGN_KIND, campaignTrashKind, SCENARIO_KIND, scenarioTrashKind } from './trash-kinds';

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
    [SCENARIO_KIND]: scenarioTrashKind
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

const scenario = (name: string) => toScenario({ ...newScenarioDraft('c'), name });

const deletion = ({ id, name }: { id: string; name: string }) => ({
  kind: CAMPAIGN_KIND,
  label: name,
  payload: { id, name }
});

const titles = async ({ store }: Setup) =>
  (await store.list()).campaigns.map((c) => [c.name, c.scenarios.map((s) => s.name)]);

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
    await expect(s.store.addScenario('gone', scenario('x'))).rejects.toThrow();
    expect(s.files.size).toBe(0);
  });

  it('adds, renames, reorders and removes scenarios', async () => {
    const s = await setup();
    const { id } = await campaign(s, 'c');
    const [a, b, c] = [
      await s.store.addScenario(id, scenario('a')),
      await s.store.addScenario(id, scenario('b')),
      await s.store.addScenario(id, scenario('c'))
    ];
    expect([a.position, b.position, c.position]).toEqual([0, 1, 2]);

    await s.store.moveScenario(id, c.id, -1);
    expect(await titles(s)).toEqual([['c', ['a', 'c', 'b']]]);
    // Nothing at either end, or for a scenario that is gone.
    await s.store.moveScenario(id, a.id, -1);
    await s.store.moveScenario(id, b.id, 1);
    await s.store.moveScenario(id, 'gone', 1);
    expect(await titles(s)).toEqual([['c', ['a', 'c', 'b']]]);

    await s.store.updateScenario(id, { ...a, name: 'A', summary: 's' });
    expect(await s.store.findScenario(id, a.id)).toEqual({ ...a, name: 'A', summary: 's' });
    await s.store.removeScenario(id, a.id);
    expect(await s.store.findScenario(id, a.id)).toBeUndefined();
    await s.store.insertScenario(id, a);
    expect(await titles(s)).toEqual([['c', ['a', 'c', 'b']]]);
  });
});

describe('campaign trash', () => {
  it('hides a deleted campaign, and brings it back whole', async () => {
    const s = await setup();
    const made = await campaign(s, 'c');
    await s.store.addScenario(made.id, scenario('a'));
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

  it('puts a scenario in the trash of its campaign, and back at its rank', async () => {
    const s = await setup();
    const { id } = await campaign(s, 'c');
    const a = await s.store.addScenario(id, scenario('a'));
    await s.store.addScenario(id, scenario('b'));
    const entry = await s.trashOf(id).move({ kind: SCENARIO_KIND, label: 'a', payload: a });
    expect(await titles(s)).toEqual([['c', ['b']]]);
    await s.trashOf(id).restore(entry);
    expect(await titles(s)).toEqual([['c', ['a', 'b']]]);
  });

  it('refuses payloads it did not make', () => {
    for (const payload of [null, {}, { id: 'a', name: 'n' }]) {
      expect(() => scenarioTrashKind.restore(payload)).toThrow(/payload/);
    }
    expect(() => campaignTrashKind(async () => {}).remove({})).toThrow(/payload/);
  });
});

describe('several trashes', () => {
  async function filled() {
    const s = await setup();
    const kept = await campaign(s, 'kept');
    const gone = await campaign(s, 'gone');
    const a = await s.store.addScenario(kept.id, scenario('a'));
    const b = await s.store.addScenario(gone.id, scenario('b'));
    await s.trashOf(kept.id).move({ kind: SCENARIO_KIND, label: 'a', payload: a });
    await s.trashOf(gone.id).move({ kind: SCENARIO_KIND, label: 'b', payload: b });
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
