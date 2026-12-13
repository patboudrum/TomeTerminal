/**
 * The trash of one database. Deleting and restoring happen in the same transaction as the
 * statements that remove or recreate the item, so nothing can be lost or duplicated in between.
 */
import type { Database, Statement } from '$lib/storage/database';

export interface TrashEntry {
  readonly id: string;
  /** Which module can restore it, e.g. `table`. */
  readonly kind: string;
  /** Name shown to the player. */
  readonly label: string;
  /** Whatever the module needs to recreate the item. */
  readonly payload: unknown;
  readonly deletedAt: string;
}

/** What a module hands over to delete something. */
export type Deletion = Pick<TrashEntry, 'kind' | 'label' | 'payload'>;

/**
 * How a module takes an item out of its tables and puts it back. Both receive the payload,
 * which the module validates.
 */
export interface TrashKind {
  remove(payload: unknown): readonly Statement[];
  restore(payload: unknown): readonly Statement[];
  /**
   * For what lives outside the database: erases it when the deletion is made permanent, and
   * returns the statements to run with the removal of the entry.
   */
  purge?(payload: unknown): Promise<readonly Statement[]>;
  /** The history scope that no longer exists once the item is gone for good. */
  scopeOf?(payload: unknown): string;
}

export type TrashKinds = Readonly<Record<string, TrashKind>>;

export function createTrash(
  open: () => Promise<Database>,
  kinds: TrashKinds,
  now: () => Date = () => new Date(),
  newId: () => string = () => crypto.randomUUID()
) {
  async function find(id: string): Promise<TrashEntry> {
    const db = await open();
    const [row] = await db.query('SELECT * FROM trash WHERE id = ?', [id]);
    if (!row) throw new Error(`Not in the trash: ${id}`);
    return toEntry(row);
  }

  function kindOf(name: string): TrashKind {
    const kind = kinds[name];
    if (!kind) throw new Error(`Unknown kind of item: ${name}`);
    return kind;
  }

  const erase = (id: string): Statement => ({
    sql: 'DELETE FROM trash WHERE id = ?',
    params: [id]
  });

  async function purge(id: string): Promise<void> {
    const db = await open();
    const [row] = await db.query('SELECT kind FROM trash WHERE id = ?', [id]);
    const kind = row && kinds[String(row.kind)];
    const extra = kind?.purge ? await kind.purge((await find(id)).payload) : [];
    await db.batch([...extra, erase(id)]);
  }

  return {
    /** Passing the `id` of an earlier entry redoes that deletion under the same identity. */
    async move(deletion: Deletion, id: string = newId()): Promise<string> {
      const { kind, label, payload } = deletion;
      await (
        await open()
      ).batch([
        {
          sql: 'INSERT INTO trash (id, kind, label, payload, deleted_at) VALUES (?, ?, ?, ?, ?)',
          params: [id, kind, label, JSON.stringify(payload ?? null), now().toISOString()]
        },
        ...kindOf(kind).remove(payload)
      ]);
      return id;
    },

    /** Recreates the item; returns the entry so that the restoration can be undone. */
    async restore(id: string): Promise<TrashEntry> {
      const entry = await find(id);
      await (await open()).batch([...kindOf(entry.kind).restore(entry.payload), erase(id)]);
      return entry;
    },

    purge,

    async empty(): Promise<void> {
      const db = await open();
      // One at a time for those with something to erase: a failure then keeps their entries.
      for (const row of await db.query('SELECT id, kind FROM trash')) {
        if (kinds[String(row.kind)]?.purge) await purge(String(row.id));
      }
      await db.batch([{ sql: 'DELETE FROM trash' }]);
    },

    /** Most recently deleted first. */
    async list(): Promise<TrashEntry[]> {
      const db = await open();
      const rows = await db.query('SELECT * FROM trash ORDER BY deleted_at DESC, rowid DESC');
      return rows.map(toEntry);
    }
  };
}

function toEntry(row: Record<string, unknown>): TrashEntry {
  return {
    id: String(row.id),
    kind: String(row.kind),
    label: String(row.label),
    payload: JSON.parse(String(row.payload)) as unknown,
    deletedAt: String(row.deleted_at)
  };
}
