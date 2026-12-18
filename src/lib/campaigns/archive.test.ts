import { describe, expect, it } from 'vitest';
import { insertEntry } from '$lib/journal/store';
import { insertSheet } from '$lib/sheets/play/store';
import { CAMPAIGN_MIGRATIONS } from '$lib/storage/campaign-schema';
import { LIBRARY_MIGRATIONS } from '$lib/storage/library-schema';
import { migrate, SchemaTooNewError } from '$lib/storage/migrations';
import { nodeDatabase } from '$lib/storage/testing/node-database';
import {
  archiveFileName,
  copyName,
  duplicatePlan,
  exportPlan,
  refusalOf,
  type CopyPlan
} from './archive';
import {
  newCampaignDraft,
  newElementDraft,
  newStoryDraft,
  toCampaign,
  toElement,
  toStoryItem
} from './draft';
import { createCampaignStore } from './store';
import type { Campaign, ElementKind } from './types';

/** A data folder in memory: one database per campaign, as on disk. */
async function setup() {
  const library = nodeDatabase();
  await migrate(library, LIBRARY_MIGRATIONS);
  const files = new Map<string, ReturnType<typeof nodeDatabase>>();
  const database = async (id: string) => {
    let db = files.get(id);
    if (!db) files.set(id, (db = nodeDatabase()));
    await migrate(db, CAMPAIGN_MIGRATIONS);
    return db;
  };
  const store = createCampaignStore({
    library: async () => library,
    database,
    folders: async () => [...files.keys()]
  });
  return { files, database, store };
}

type Setup = Awaited<ReturnType<typeof setup>>;

/** A campaign that has been played: story, elements, a picture, a tension and a trash. */
async function played({ store, database }: Setup): Promise<Campaign> {
  const made = toCampaign({ ...newCampaignDraft('en'), name: 'Lands', genre: 'Fantasy' });
  await store.save(made);
  let parentId = '';
  for (const level of ['scenario', 'session', 'scene'] as const) {
    const item = toStoryItem({ ...newStoryDraft(level, made.id, parentId), name: level });
    await store.add(made.id, level, item);
    if (level === 'scene') await store.setCurrentScene(made.id, item.id);
    parentId = item.id;
  }
  const element = (kind: ElementKind) =>
    toElement({ ...newElementDraft(made.id, kind), name: kind });
  const thread = element('thread');
  const clock = element('clock');
  await store.insertElement(made.id, thread);
  await store.insertElement(made.id, clock);
  await store.setElementActive(made.id, thread.id, false);
  await store.setElementValue(made.id, clock.id, 3);
  await store.setTension(made.id, 4);
  await (
    await database(made.id)
  ).batch([
    insertEntry({
      id: 'j',
      title: '',
      body: 'night',
      storyId: '',
      tags: [],
      createdAt: '2026',
      updatedAt: '2026'
    }),
    insertSheet({
      id: 'sh',
      name: 'Élodie',
      templateId: 't',
      templateVersion: 1,
      values: { v: 'x' },
      createdAt: '2026',
      updatedAt: '2026'
    })
  ]);
  await store.insertMedia(made.id, [
    { id: 'm', kind: 'map', name: 'Map', description: '', file: 'm.png', createdAt: '2026' }
  ]);
  const db = await database(made.id);
  await db.batch([
    { sql: "INSERT INTO trash VALUES ('t', 'note', 'gone', '{}', '2026')", params: [] }
  ]);
  return made;
}

/** What the native side does with a plan, the media files aside. */
async function copy({ database }: Setup, source: string, target: string, plan: CopyPlan) {
  const from = await database(source);
  const to = await database(target);
  for (const table of [
    'meta',
    'scenarios',
    'sessions',
    'scenes',
    'elements',
    'media',
    'journal',
    'sheets',
    'trash'
  ]) {
    for (const row of await from.query(`SELECT * FROM ${table}`)) {
      const columns = Object.keys(row);
      await to.batch([
        {
          sql: `INSERT INTO ${table} (${columns.join(', ')})
            VALUES (${columns.map(() => '?').join(', ')})`,
          params: Object.values(row)
        }
      ]);
    }
  }
  await to.batch(plan.statements);
  return to;
}

const loaded = async ({ store }: Setup, id: string) =>
  (await store.list()).campaigns.find((campaign) => campaign.id === id)!;

const rows = async (db: Awaited<ReturnType<Setup['database']>>, table: string) =>
  (await db.query(`SELECT * FROM ${table}`)).length;

describe('a full copy', () => {
  it('holds all that the campaign holds, under its own name, with an empty trash', async () => {
    const s = await setup();
    const source = await played(s);
    await s.store.setArchived(source.id, true);
    const definition = { ...source, id: 'copy', name: 'Lands (copy)' };
    expect(duplicatePlan(definition, 'full').statements).not.toContainEqual(
      expect.objectContaining({ params: ['campaign', expect.stringContaining('"id"')] })
    );
    const db = await copy(s, source.id, 'copy', duplicatePlan(definition, 'full'));

    const [original, copied] = [await loaded(s, source.id), await loaded(s, 'copy')];
    expect(copied).toEqual({ ...original, ...definition, archived: false });
    expect(await rows(db, 'trash')).toBe(0);
    expect(await rows(db, 'journal')).toBe(1);
    expect(await rows(db, 'sheets')).toBe(1);
    expect(await db.query(duplicatePlan(definition, 'full').files.sql)).toEqual([
      { file: 'm.png' }
    ]);
  });
});

describe('a template copy', () => {
  it('keeps what a new game starts from, and nothing of what was played', async () => {
    const s = await setup();
    const source = await played(s);
    const definition = { ...source, id: 'new', name: 'Lands (new game)' };
    await copy(s, source.id, 'new', duplicatePlan(definition, 'template'));

    const made = await loaded(s, 'new');
    expect(made).toMatchObject({ name: 'Lands (new game)', genre: 'Fantasy' });
    expect(made.scenarios.map((scenario) => [scenario.name, scenario.children])).toEqual([
      ['scenario', []]
    ]);
    expect([made.currentSceneId, made.tension]).toEqual(['', 0]);
    expect(made.elements.map(({ kind, value, active }) => [kind, value, active])).toEqual([
      ['thread', 0, true],
      ['clock', 0, true]
    ]);
    expect(made.media).toHaveLength(1);
    // The journal tells what was played.
    expect(await rows(await s.database('new'), 'journal')).toBe(0);
    // So do the values typed on the sheets.
    expect(await rows(await s.database('new'), 'sheets')).toBe(0);
  });
});

describe('archiving', () => {
  it('is kept in the campaign itself, and undone by the opposite', async () => {
    const s = await setup();
    const { id } = await played(s);
    expect((await loaded(s, id)).archived).toBe(false);
    await s.store.setArchived(id, true);
    await s.store.setArchived(id, true);
    expect((await loaded(s, id)).archived).toBe(true);
    await s.store.setArchived(id, false);
    expect((await loaded(s, id)).archived).toBe(false);
  });

  it('never creates a campaign', async () => {
    const s = await setup();
    await expect(s.store.setArchived('gone', true)).rejects.toThrow('No such campaign');
    await expect(s.store.adopt('gone')).rejects.toThrow('No such campaign');
  });
});

describe('an unpacked archive', () => {
  it('becomes a campaign without a trash, and not archived', async () => {
    const s = await setup();
    const source = await played(s);
    await s.store.setArchived(source.id, true);
    const adopted = await s.store.adopt(source.id);
    expect(adopted).toMatchObject({ name: 'Lands', archived: false, tension: 4 });
    expect(await rows(await s.database(source.id), 'trash')).toBe(0);
    expect(exportPlan().statements).toContainEqual({ sql: 'DELETE FROM trash' });
  });

  it('is refused without a readable campaign in it', async () => {
    const s = await setup();
    s.files.set('blank', nodeDatabase());
    await expect(s.store.adopt('blank')).rejects.toThrow('No campaign');
    const newer = nodeDatabase();
    await newer.batch([{ sql: 'PRAGMA user_version = 99' }]);
    s.files.set('newer', newer);
    await expect(s.store.adopt('newer')).rejects.toThrow(SchemaTooNewError);
  });
});

describe('names', () => {
  it('cuts the name of a copy so that its mark still fits', () => {
    const label = (name: string) => `${name} (copy)`;
    expect(copyName('Lands', label)).toBe('Lands (copy)');
    const long = copyName('a'.repeat(100), label);
    expect(long).toHaveLength(100);
    expect(long.endsWith('a (copy)')).toBe(true);
  });

  it('proposes a file name every system accepts', () => {
    expect(archiveFileName('Lands: the "north"')).toBe('Lands the north.zip');
    expect(archiveFileName('...')).toBe('campaign.zip');
  });

  it('reads why an import was refused', () => {
    expect(refusalOf('notArchive')).toBe('notArchive');
    expect(refusalOf(new Error('Error: tooNew'))).toBe('tooNew');
    expect(refusalOf('tooLarge')).toBe('tooLarge');
    expect(refusalOf('cannot write /x: no space')).toBe('failed');
  });
});
