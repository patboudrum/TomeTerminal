/** The threads and characters kept in the library database. */
import type { Database, Row, Statement } from '$lib/storage/database';
import type { TrashKind } from '$lib/trash/trash';
import { SCENE_KINDS, type SceneItem, type SceneKind } from '../types';

/** What the player types; without an `id`, a new item. */
export interface SceneDraft {
  readonly id?: string | undefined;
  readonly kind: SceneKind;
  readonly name: string;
}

export const SCENE_KIND = 'scene-item';
export const SCENE_NAME_MAX = 100;

/** The item a draft becomes, over the existing one if any; throws on an unusable name. */
export function fromDraft(draft: SceneDraft, existing?: SceneItem): SceneItem {
  const name = draft.name.trim();
  if (!name || name.length > SCENE_NAME_MAX) throw new Error('Invalid scene item');
  return {
    id: existing?.id ?? crypto.randomUUID(),
    kind: existing?.kind ?? draft.kind,
    name,
    active: existing?.active ?? true,
    createdAt: existing?.createdAt ?? new Date().toISOString()
  };
}

const insert = ({ id, kind, name, active, createdAt }: SceneItem): Statement => ({
  sql: 'INSERT INTO scene_items (id, kind, name, active, created_at) VALUES (?, ?, ?, ?, ?)',
  params: [id, kind, name, Number(active), createdAt]
});

function insertOrIgnore(item: SceneItem): Statement {
  const { sql, params } = insert(item);
  return { sql: sql.replace('INSERT', 'INSERT OR IGNORE'), ...(params && { params }) };
}

const remove = (id: string): Statement => ({
  sql: 'DELETE FROM scene_items WHERE id = ?',
  params: [id]
});

const isKind = (value: unknown): value is SceneKind =>
  (SCENE_KINDS as readonly unknown[]).includes(value);

function fromPayload(payload: unknown): SceneItem {
  const item = payload as Partial<Record<keyof SceneItem, unknown>> | null;
  const strings = ['id', 'name', 'createdAt'] as const;
  if (
    !strings.every((key) => typeof item?.[key] === 'string') ||
    typeof item?.active !== 'boolean' ||
    !isKind(item.kind)
  ) {
    throw new Error('Invalid scene item payload');
  }
  return item as SceneItem;
}

export const sceneTrashKind: TrashKind = {
  remove: (payload) => [remove(fromPayload(payload).id)],
  restore: (payload) => [insert(fromPayload(payload))]
};

/** A row of a kind unknown here (written by another version) is left out, not lost. */
const toItem = (row: Row): SceneItem | undefined =>
  isKind(row.kind)
    ? {
        id: String(row.id),
        kind: row.kind,
        name: String(row.name),
        active: row.active === 1,
        createdAt: String(row.created_at)
      }
    : undefined;

export function createSceneStore(open: () => Promise<Database>) {
  const run = async (statement: Statement) => (await open()).batch([statement]);
  return {
    /** The active ones first, then in the order they were added. */
    async list(): Promise<SceneItem[]> {
      const rows = await (
        await open()
      ).query('SELECT * FROM scene_items ORDER BY active DESC, created_at, rowid');
      return rows.map(toItem).filter((item) => item !== undefined);
    },

    async find(id: string): Promise<SceneItem | undefined> {
      const [row] = await (await open()).query('SELECT * FROM scene_items WHERE id = ?', [id]);
      return row && toItem(row);
    },

    insert: (item: SceneItem) => run(insert(item)),

    /** Changes nothing when the item is gone. */
    update: ({ id, name, active }: SceneItem) =>
      run({
        sql: 'UPDATE scene_items SET name = ?, active = ? WHERE id = ?',
        params: [name, Number(active), id]
      }),

    remove: (id: string) => run(remove(id)),

    /** Adds those that are not there; for items that come back from a campaign. */
    async insertAll(items: readonly SceneItem[]): Promise<void> {
      await (await open()).batch(items.map(insertOrIgnore));
    },

    async removeAll(ids: readonly string[]): Promise<void> {
      await (await open()).batch(ids.map(remove));
    }
  };
}
