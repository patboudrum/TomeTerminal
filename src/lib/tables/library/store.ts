/** The random tables kept in the library database. */
import type { Database, Row, Statement } from '$lib/storage/database';
import type { TrashKind } from '$lib/trash/trash';
import { parseTable } from '../parse';
import type { StoredTable } from './draft';

export const TABLE_KIND = 'table';

const insert = (stored: StoredTable): Statement => ({
  sql: `INSERT INTO random_tables (id, definition, folder, tags, favorite, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`,
  params: [
    stored.table.id,
    JSON.stringify(stored.table),
    stored.folder,
    JSON.stringify(stored.tags),
    Number(stored.favorite),
    stored.createdAt,
    stored.updatedAt
  ]
});

const remove = (id: string): Statement => ({
  sql: 'DELETE FROM random_tables WHERE id = ?',
  params: [id]
});

const update = ({ table, folder, tags, favorite, updatedAt }: StoredTable): Statement => ({
  sql: `UPDATE random_tables
    SET definition = ?, folder = ?, tags = ?, favorite = ?, updated_at = ? WHERE id = ?`,
  params: [
    JSON.stringify(table),
    folder,
    JSON.stringify(tags),
    Number(favorite),
    updatedAt,
    table.id
  ]
});

const isTagList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((tag) => typeof tag === 'string');

/** Validates what comes from the trash or the database; throws on anything else. */
function checkStored(data: unknown): StoredTable {
  const stored = data as Partial<Record<keyof StoredTable, unknown>> | null;
  const { folder, tags, favorite, createdAt, updatedAt } = stored ?? {};
  if (
    typeof folder !== 'string' ||
    !isTagList(tags) ||
    typeof favorite !== 'boolean' ||
    typeof createdAt !== 'string' ||
    typeof updatedAt !== 'string'
  ) {
    throw new Error('Invalid table payload');
  }
  return { table: parseTable(stored?.table), folder, tags, favorite, createdAt, updatedAt };
}

export const tableTrashKind: TrashKind = {
  remove: (payload) => [remove(checkStored(payload).table.id)],
  restore: (payload) => [insert(checkStored(payload))]
};

/** An unreadable row (damaged, or written by another version) is not shown, but kept. */
function fromRow(row: Row): StoredTable[] {
  try {
    return [
      checkStored({
        table: JSON.parse(String(row.definition)),
        folder: row.folder,
        tags: JSON.parse(String(row.tags)),
        favorite: row.favorite === 1,
        createdAt: row.created_at,
        updatedAt: row.updated_at
      })
    ];
  } catch (error) {
    console.error(error);
    return [];
  }
}

export interface Changes {
  readonly added?: readonly StoredTable[];
  readonly updated?: readonly StoredTable[];
  readonly removed?: readonly string[];
}

export function createTableStore(open: () => Promise<Database>) {
  const run = async (statements: readonly Statement[]) => (await open()).batch(statements);
  return {
    async list(): Promise<StoredTable[]> {
      return (await (await open()).query('SELECT * FROM random_tables')).flatMap(fromRow);
    },

    async find(id: string): Promise<StoredTable | undefined> {
      const rows = await (await open()).query('SELECT * FROM random_tables WHERE id = ?', [id]);
      return rows.flatMap(fromRow)[0];
    },

    insert: (stored: StoredTable) => run([insert(stored)]),

    /** Changes nothing when the table is gone. */
    update: (stored: StoredTable) => run([update(stored)]),

    /** All these changes, or none of them. */
    write: ({ added = [], updated = [], removed = [] }: Changes) =>
      run([...removed.map(remove), ...added.map(insert), ...updated.map(update)]),

    remove: (id: string) => run([remove(id)]),

    /** Files all these tables at once. */
    moveToFolder: (ids: readonly string[], folder: string) =>
      run(
        ids.map((id) => ({
          sql: 'UPDATE random_tables SET folder = ? WHERE id = ?',
          params: [folder, id]
        }))
      )
  };
}
