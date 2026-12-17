/** The single values of a campaign database, by key. */
import type { Statement } from '$lib/storage/database';

export const META = {
  definition: 'campaign',
  currentScene: 'currentScene',
  tension: 'tension',
  archived: 'archived'
} as const;

export type MetaKey = (typeof META)[keyof typeof META];

export const writeMeta = (key: MetaKey, value: string): Statement => ({
  sql: 'INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)',
  params: [key, value]
});

export const deleteMeta = (key: MetaKey): Statement => ({
  sql: 'DELETE FROM meta WHERE key = ?',
  params: [key]
});
