/** How campaigns, scenarios, sessions and scenes go to the trash. */
import type { Statement } from '$lib/storage/database';
import type { TrashKind } from '$lib/trash/trash';
import { childLevel } from './story';
import type { Level, StoryItem, StoryNode } from './types';

export const CAMPAIGN_KIND = 'campaign';

const TABLES: Readonly<Record<Level, string>> = {
  scenario: 'scenarios',
  session: 'sessions',
  scene: 'scenes'
};

/** The column naming what an item belongs to; a scenario belongs to the campaign itself. */
export const PARENT_COLUMN: Readonly<Partial<Record<Level, string>>> = {
  session: 'scenario_id',
  scene: 'session_id'
};

export const tableOf = (level: Level): string => TABLES[level];

export function insertItem(level: Level, item: StoryItem): Statement {
  const parent = PARENT_COLUMN[level];
  const columns = ['id', 'name', 'summary', 'position', 'created_at', ...(parent ? [parent] : [])];
  return {
    sql: `INSERT INTO ${TABLES[level]} (${columns.join(', ')})
      VALUES (${columns.map(() => '?').join(', ')})`,
    params: [
      item.id,
      item.name,
      item.summary,
      item.position,
      item.createdAt,
      ...(parent ? [item.parentId] : [])
    ]
  };
}

export const removeItem = (level: Level, id: string): Statement => ({
  sql: `DELETE FROM ${TABLES[level]} WHERE id = ?`,
  params: [id]
});

function campaignId(payload: unknown): string {
  const id = (payload as { id?: unknown } | null)?.id;
  if (typeof id !== 'string') throw new Error('Invalid campaign payload');
  return id;
}

/**
 * In the library: a deleted campaign is only hidden, so that it can come back whole. Its folder
 * is erased when the deletion is made permanent.
 */
export function campaignTrashKind(erase: (id: string) => Promise<void>): TrashKind {
  const unhide = (id: string): Statement => ({
    sql: 'DELETE FROM deleted_campaigns WHERE id = ?',
    params: [id]
  });
  return {
    remove: (payload) => [
      { sql: 'INSERT INTO deleted_campaigns (id) VALUES (?)', params: [campaignId(payload)] }
    ],
    restore: (payload) => [unhide(campaignId(payload))],
    async purge(payload) {
      const id = campaignId(payload);
      await erase(id);
      return [unhide(id)];
    },
    scopeOf: campaignId
  };
}

/** The item of a payload with everything under it, checked. */
function fromPayload(level: Level, payload: unknown): StoryNode {
  const node = payload as Partial<Record<keyof StoryNode, unknown>> | null;
  const strings = ['id', 'name', 'summary', 'createdAt'] as const;
  const parented = PARENT_COLUMN[level] !== undefined;
  // Entries made before sessions existed have neither a parent nor children.
  const children = node?.children ?? [];
  const next = childLevel(level);
  if (
    !strings.every((key) => typeof node?.[key] === 'string') ||
    typeof node?.position !== 'number' ||
    (parented && typeof node.parentId !== 'string') ||
    !Array.isArray(children) ||
    (!next && children.length > 0)
  ) {
    throw new Error(`Invalid ${level} payload`);
  }
  return {
    ...(node as unknown as StoryNode),
    parentId: parented ? String(node.parentId) : '',
    children: next ? children.map((child) => fromPayload(next, child)) : []
  };
}

/** Parents before their children. */
function walk(level: Level, node: StoryNode): { level: Level; node: StoryNode }[] {
  const next = childLevel(level);
  return [{ level, node }, ...(next ? node.children.flatMap((child) => walk(next, child)) : [])];
}

/**
 * Entries deleted on their own earlier, under what is now gone for good: they could never be
 * restored. Followed down, as a scene may belong to a session that has its own entry.
 */
const PURGE_ORPHANS = `WITH RECURSIVE gone(id) AS (
    SELECT value FROM json_each(?)
    UNION
    SELECT node.value FROM gone
      JOIN trash ON trash.payload ->> 'parentId' = gone.id
      JOIN json_tree(trash.payload) AS node ON node.key = 'id'
  )
  DELETE FROM trash WHERE payload ->> 'parentId' IN (SELECT id FROM gone)`;

/** In the database of the campaign: an item leaves and comes back with all it holds. */
export function storyTrashKind(level: Level): TrashKind {
  const items = (payload: unknown) => walk(level, fromPayload(level, payload));
  return {
    // Children first, as the database requires. Anything not in the payload makes it fail
    // rather than be lost.
    remove: (payload) =>
      items(payload)
        .reverse()
        .map(({ level: at, node }) => removeItem(at, node.id)),
    restore: (payload) => items(payload).map(({ level: at, node }) => insertItem(at, node)),
    async purge(payload) {
      const ids = items(payload).map(({ node }) => node.id);
      return [{ sql: PURGE_ORPHANS, params: [JSON.stringify(ids)] }];
    }
  };
}
