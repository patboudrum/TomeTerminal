/** The journal entries of a campaign database: their rows and their trash. */
import type { Database, Row, Statement } from '$lib/storage/database';
import type { TrashKind } from '$lib/trash/trash';
import type { EntrySummary, EntryText, JournalEntry } from './types';

export const JOURNAL_KIND = 'journal';

export function insertEntry(entry: JournalEntry): Statement {
  const { id, title, body, storyId, tags, createdAt, updatedAt } = entry;
  return {
    sql: `INSERT INTO journal (id, title, body, story_id, tags, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
    params: [id, title, body, storyId, JSON.stringify(tags), createdAt, updatedAt]
  };
}

export const removeEntry = (id: string): Statement => ({
  sql: 'DELETE FROM journal WHERE id = ?',
  params: [id]
});

const isTagList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((tag) => typeof tag === 'string');

/** A database may come from elsewhere: tags that cannot be read do not hide an entry. */
function readTags(stored: unknown): string[] {
  try {
    const tags: unknown = JSON.parse(String(stored));
    return isTagList(tags) ? tags : [];
  } catch {
    return [];
  }
}

const toSummary = (row: Row): EntrySummary => ({
  id: String(row.id),
  title: String(row.title),
  storyId: String(row.story_id),
  tags: readTags(row.tags),
  createdAt: String(row.created_at),
  updatedAt: String(row.updated_at)
});

const toEntry = (row: Row): JournalEntry => ({ ...toSummary(row), body: String(row.body) });

/** The newest first, without the bodies. */
export async function listEntries(db: Database): Promise<EntrySummary[]> {
  const rows = await db.query(
    `SELECT id, title, story_id, tags, created_at, updated_at FROM journal
      ORDER BY created_at DESC, rowid DESC`
  );
  return rows.map(toSummary);
}

/** The newest first, with their texts. */
export async function listFullEntries(db: Database): Promise<JournalEntry[]> {
  const rows = await db.query('SELECT * FROM journal ORDER BY created_at DESC, rowid DESC');
  return rows.map(toEntry);
}

export async function findEntry(db: Database, id: string): Promise<JournalEntry | undefined> {
  const [row] = await db.query('SELECT * FROM journal WHERE id = ?', [id]);
  return row && toEntry(row);
}

/** Fails when the entry is gone: what was typed must not be taken as saved. */
export async function updateEntry(
  db: Database,
  id: string,
  { title, body, storyId, tags }: EntryText,
  updatedAt: string
): Promise<void> {
  if (!(await findEntry(db, id))) throw new Error('This journal entry is gone');
  await db.batch([
    {
      sql: `UPDATE journal SET title = ?, body = ?, story_id = ?, tags = ?, updated_at = ?
        WHERE id = ?`,
      params: [title, body, storyId, JSON.stringify(tags), updatedAt, id]
    }
  ]);
}

function fromPayload(payload: unknown): JournalEntry {
  const entry = payload as Partial<Record<keyof JournalEntry, unknown>> | null;
  const keys = ['id', 'title', 'body', 'createdAt', 'updatedAt'] as const;
  // What was deleted before entries had a place and tags has neither.
  const storyId = entry?.storyId ?? '';
  const tags = entry?.tags ?? [];
  if (
    !keys.every((key) => typeof entry?.[key] === 'string') ||
    typeof storyId !== 'string' ||
    !isTagList(tags)
  ) {
    throw new Error('Invalid journal payload');
  }
  return { ...(entry as unknown as JournalEntry), storyId, tags };
}

/** In the database of the campaign. */
export const journalTrashKind: TrashKind = {
  remove: (payload) => [removeEntry(fromPayload(payload).id)],
  restore: (payload) => [insertEntry(fromPayload(payload))]
};
