import { describe, expect, it } from 'vitest';
import { duplicatePlan, exportPlan } from '$lib/campaigns/archive';
import { prepareCampaignDatabase, CAMPAIGN_MIGRATIONS } from '$lib/storage/campaign-schema';
import { migrate } from '$lib/storage/migrations';
import { nodeDatabase } from '$lib/storage/testing/node-database';
import { excerptParts, matchExpression, searchEntries } from './search';
import { insertEntry, removeEntry, updateEntry } from './store';
import type { JournalEntry } from './types';

const entry = (id: string, changes: Partial<JournalEntry> = {}): JournalEntry => ({
  id,
  title: '',
  body: '',
  storyId: '',
  tags: [],
  createdAt: '2026',
  updatedAt: '2026',
  ...changes
});

async function journal(...entries: JournalEntry[]) {
  const db = nodeDatabase();
  await prepareCampaignDatabase(db);
  if (entries.length) await db.batch(entries.map(insertEntry));
  return db;
}

const ids = async (db: Awaited<ReturnType<typeof journal>>, query: string) =>
  [...(await searchEntries(db, query)).keys()].sort();

/** What the native side refuses in an imported database. */
const activeObjects = async (db: Awaited<ReturnType<typeof journal>>) =>
  (
    await db.query(
      `SELECT name FROM sqlite_master
        WHERE type IN ('trigger', 'view') OR sql LIKE 'CREATE VIRTUAL%'`
    )
  ).length;

describe('a query', () => {
  it('asks for every word, as the start of a word', () => {
    expect(matchExpression('  old  tow ')).toBe('"old"* "tow"*');
  });

  it('holds no operator and no syntax of its own', () => {
    expect(matchExpression('a" OR (b) -c NEAR: *')).toBe('"a"""* "OR"* "(b)"* "-c"* "NEAR:"*');
    expect(matchExpression(' " * - … ')).toBe('');
    expect(matchExpression('a\u0000b')).toBe('"a"* "b"*');
  });
});

describe('searching the journal', () => {
  const tower = entry('1', { title: 'The tower', body: 'Élise climbs the stairs.' });
  const harbour = entry('2', { body: 'Nothing moves in the harbour.', tags: ['rêve'] });

  it('looks in titles, texts and tags, whatever the case and the accents', async () => {
    const db = await journal(tower, harbour);
    expect(await ids(db, 'TOWER')).toEqual(['1']);
    expect(await ids(db, 'elise stai')).toEqual(['1']);
    expect(await ids(db, 'reve')).toEqual(['2']);
    expect(await ids(db, 'the')).toEqual(['1', '2']);
    expect(await ids(db, 'tower harbour')).toEqual([]);
    expect(await ids(db, '***')).toEqual([]);
  });

  it('takes anything typed without failing', async () => {
    const db = await journal(tower);
    for (const typed of ['"', 'a"b', 'AND', 'NOT', 'x:y', '^', 'col : (', "l'", '{a}', '+']) {
      await expect(searchEntries(db, typed)).resolves.toBeDefined();
    }
  });

  it('follows what is changed, deleted and brought back', async () => {
    const db = await journal(tower, harbour);
    await updateEntry(db, '1', { ...tower, body: 'A quiet well.' }, '2027');
    expect(await ids(db, 'stairs')).toEqual([]);
    expect(await ids(db, 'well')).toEqual(['1']);
    await db.batch([removeEntry('1')]);
    expect(await ids(db, 'well')).toEqual([]);
    await db.batch([insertEntry(tower)]);
    expect(await ids(db, 'stairs')).toEqual(['1']);
    await db.batch([
      { sql: "INSERT INTO journal_search (journal_search, rank) VALUES ('integrity-check', 1)" }
    ]);
  });

  it('marks the words found in an excerpt of the text', async () => {
    const db = await journal(tower);
    const [excerpt] = (await searchEntries(db, 'stair')).values();
    expect(excerptParts(excerpt!)).toContainEqual({ text: 'stairs', hit: true });
    const [titled] = (await searchEntries(db, 'tower')).values();
    expect(excerptParts(titled!)).toEqual([]);
  });

  it('finds the entries written before the index was there', async () => {
    const db = nodeDatabase();
    await migrate(
      db,
      CAMPAIGN_MIGRATIONS.filter((migration) => migration.version <= 9)
    );
    await db.batch([insertEntry(tower)]);
    await prepareCampaignDatabase(db);
    expect(await ids(db, 'tower')).toEqual(['1']);
    expect(db.backups).toEqual([9]);
  });

  it('leaves the index out of a copy, and builds it again', async () => {
    const copy = { id: 'c', name: 'Copy' } as Parameters<typeof duplicatePlan>[0];
    for (const plan of [exportPlan(), duplicatePlan(copy, 'full')]) {
      const db = await journal(tower, harbour);
      await db.batch(plan.statements);
      expect(await activeObjects(db)).toBe(0);
      // Without its triggers, the journal is still written.
      await db.batch([removeEntry('2')]);
      await prepareCampaignDatabase(db);
      expect(await activeObjects(db)).toBe(4);
      expect(await ids(db, 'the')).toEqual(['1']);
    }
  });
});
