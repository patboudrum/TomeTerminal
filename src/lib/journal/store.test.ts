import { describe, expect, it } from 'vitest';
import { CAMPAIGN_MIGRATIONS } from '$lib/storage/campaign-schema';
import { migrate } from '$lib/storage/migrations';
import { nodeDatabase } from '$lib/storage/testing/node-database';
import { createTrash } from '$lib/trash/trash';
import {
  findEntry,
  insertEntry,
  JOURNAL_KIND,
  journalTrashKind,
  listEntries,
  updateEntry
} from './store';
import type { JournalEntry } from './types';

const entry = (id: string, createdAt: string): JournalEntry => ({
  id,
  title: `title ${id}`,
  body: `# body ${id}`,
  storyId: '',
  tags: [],
  createdAt,
  updatedAt: createdAt
});

async function setup() {
  const db = nodeDatabase();
  await migrate(db, CAMPAIGN_MIGRATIONS);
  await db.batch([insertEntry(entry('a', '2026-12-17')), insertEntry(entry('b', '2026-12-18'))]);
  return db;
}

describe('journal store', () => {
  it('lists the newest first, without the bodies', async () => {
    const list = await listEntries(await setup());
    expect(list.map(({ id }) => id)).toEqual(['b', 'a']);
    expect(list[0]).not.toHaveProperty('body');
  });

  it('reads and changes an entry', async () => {
    const db = await setup();
    const text = { title: '', body: 'new', storyId: 'scene', tags: ['dream', 'clue'] };
    await updateEntry(db, 'a', text, '2026-12-19');
    expect(await findEntry(db, 'a')).toEqual({
      ...entry('a', '2026-12-17'),
      ...text,
      updatedAt: '2026-12-19'
    });
    expect(await findEntry(db, 'z')).toBeUndefined();
  });

  it('does not take as saved what has nowhere to go', async () => {
    const db = await setup();
    await expect(updateEntry(db, 'z', entry('z', ''), '2026-12-19')).rejects.toThrow();
  });

  it('goes to the trash and comes back whole', async () => {
    const db = await setup();
    const trash = createTrash(async () => db, { [JOURNAL_KIND]: journalTrashKind });
    const payload = await findEntry(db, 'a');
    const id = await trash.move({ kind: JOURNAL_KIND, label: 'a', payload });
    expect(await findEntry(db, 'a')).toBeUndefined();
    await trash.restore(id);
    expect(await findEntry(db, 'a')).toEqual(payload);
  });

  it('keeps the entries written before they had a place and tags', async () => {
    const db = nodeDatabase();
    await migrate(db, CAMPAIGN_MIGRATIONS.slice(0, 7));
    await db.batch([
      {
        sql: 'INSERT INTO journal VALUES (?, ?, ?, ?, ?)',
        params: ['old', 'title', 'body', '2026-12-17', '2026-12-17']
      }
    ]);
    await migrate(db, CAMPAIGN_MIGRATIONS);
    expect(await findEntry(db, 'old')).toMatchObject({ body: 'body', storyId: '', tags: [] });
  });

  it('restores what was deleted before entries had a place and tags', async () => {
    const db = await setup();
    const old = { id: 'o', title: '', body: 'b', createdAt: '1', updatedAt: '1' };
    await db.batch(journalTrashKind.restore(old));
    expect(await findEntry(db, 'o')).toEqual({ ...old, storyId: '', tags: [] });
  });

  it('shows an entry whose tags cannot be read', async () => {
    const db = await setup();
    await db.batch([{ sql: "UPDATE journal SET tags = 'oops' WHERE id = 'a'" }]);
    expect((await findEntry(db, 'a'))?.tags).toEqual([]);
  });

  it('refuses a payload that is not an entry', () => {
    expect(() => journalTrashKind.restore({ id: 'a' })).toThrow();
    expect(() => journalTrashKind.restore({ ...entry('a', ''), tags: [1] })).toThrow();
  });
});
