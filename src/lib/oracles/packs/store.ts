/** The imported packs, kept in the library database. The built-in ones are not stored. */
import type { Database, Row, Statement } from '$lib/storage/database';
import type { TrashKind } from '$lib/trash/trash';
import { parsePack, type OraclePack } from '../pack';

export const PACK_KIND = 'oracle-pack';

export interface StoredPack {
  readonly pack: OraclePack;
  /** ISO 8601. */
  readonly importedAt: string;
}

/** A pack to keep: over an existing one, it keeps its place in the list. */
export const toKeep = (pack: OraclePack, before?: StoredPack): StoredPack => ({
  pack,
  importedAt: before?.importedAt ?? new Date().toISOString()
});

const insert = ({ pack, importedAt }: StoredPack): Statement => ({
  sql: 'INSERT INTO oracle_packs (id, definition, imported_at) VALUES (?, ?, ?)',
  params: [pack.id, JSON.stringify(pack), importedAt]
});

const remove = (id: string): Statement => ({
  sql: 'DELETE FROM oracle_packs WHERE id = ?',
  params: [id]
});

function fromPayload(payload: unknown): StoredPack {
  const stored = payload as Partial<Record<keyof StoredPack, unknown>> | null;
  if (typeof stored?.importedAt !== 'string') throw new Error('Invalid oracle pack payload');
  return { pack: parsePack(stored.pack), importedAt: stored.importedAt };
}

export const packTrashKind: TrashKind = {
  remove: (payload) => [remove(fromPayload(payload).pack.id)],
  // Fails when a pack of this id was imported since: nothing is overwritten.
  restore: (payload) => [insert(fromPayload(payload))]
};

/** A pack that cannot be read (damaged, or written by another version) is left out, not lost. */
function toStored(row: Row): StoredPack | undefined {
  try {
    return {
      pack: parsePack(JSON.parse(String(row.definition))),
      importedAt: String(row.imported_at)
    };
  } catch {
    return undefined;
  }
}

export function createPackStore(open: () => Promise<Database>) {
  return {
    /** In the order of their first import. */
    async list(): Promise<StoredPack[]> {
      const rows = await (
        await open()
      ).query('SELECT * FROM oracle_packs ORDER BY imported_at, rowid');
      return rows.map(toStored).filter((stored) => stored !== undefined);
    },

    async find(id: string): Promise<StoredPack | undefined> {
      const [row] = await (await open()).query('SELECT * FROM oracle_packs WHERE id = ?', [id]);
      return row && toStored(row);
    },

    /** Adds the pack, or takes the place of the one of the same id. */
    async put(stored: StoredPack): Promise<void> {
      await (await open()).batch([remove(stored.pack.id), insert(stored)]);
    },

    async remove(id: string): Promise<void> {
      await (await open()).batch([remove(id)]);
    }
  };
}
