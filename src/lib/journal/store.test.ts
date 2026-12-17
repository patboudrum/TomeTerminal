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
    await updateEntry(db, 'a', { title: '', body: 'new' }, '2026-12-19');
    expect(await findEntry(db, 'a')).toEqual({
      ...entry('a', '2026-12-17'),
      title: '',
      body: 'new',
      updatedAt: '2026-12-19'
    });
    expect(await findEntry(db, 'z')).toBeUndefined();
  });

  it('does not take as saved what has nowhere to go', async () => {
    const db = await setup();
    await expect(updateEntry(db, 'z', { title: '', body: 'x' }, '2026-12-19')).rejects.toThrow();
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

  it('refuses a payload that is not an entry', () => {
    expect(() => journalTrashKind.restore({ id: 'a' })).toThrow();
  });
});
