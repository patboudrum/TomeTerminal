/** The elements of a campaign: their rows, their trash and how they are listed. */
import type { SceneItem } from '$lib/oracles/types';
import type { Database, Row, Statement } from '$lib/storage/database';
import type { TrashKind } from '$lib/trash/trash';
import { ELEMENT_KINDS, type CampaignElement, type ElementKind } from './types';

const isKind = (value: unknown): value is ElementKind =>
  (ELEMENT_KINDS as readonly unknown[]).includes(value);

export function insertElement(element: CampaignElement, verb = 'INSERT'): Statement {
  const { id, kind, name, description, active, player, value, size, createdAt } = element;
  const former = JSON.stringify(element.formerNames);
  return {
    sql: `${verb} INTO elements
      (id, kind, name, former_names, description, active, player, value, size, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [
      ...[id, kind, name, former, description],
      ...[Number(active), Number(player), value, size, createdAt]
    ]
  };
}

export const removeElement = (id: string): Statement => ({
  sql: 'DELETE FROM elements WHERE id = ?',
  params: [id]
});

const isNameList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((name) => typeof name === 'string');

/** A database may come from elsewhere: names that cannot be read do not hide an element. */
function readNames(stored: unknown): string[] {
  try {
    const names: unknown = JSON.parse(String(stored));
    return isNameList(names) ? names : [];
  } catch {
    return [];
  }
}

/** A row of a kind unknown here (written by another version) is left out, not lost. */
export const toElement = (row: Row): CampaignElement | undefined =>
  isKind(row.kind)
    ? {
        id: String(row.id),
        kind: row.kind,
        name: String(row.name),
        formerNames: readNames(row.former_names),
        description: String(row.description),
        active: row.active === 1,
        player: row.player === 1,
        value: Number(row.value),
        size: Number(row.size),
        createdAt: String(row.created_at)
      }
    : undefined;

export async function elementsOf(db: Database): Promise<CampaignElement[]> {
  const rows = await db.query('SELECT * FROM elements ORDER BY created_at, rowid');
  return rows.map(toElement).filter((element) => element !== undefined);
}

function fromPayload(payload: unknown): CampaignElement {
  const element = payload as Partial<Record<keyof CampaignElement, unknown>> | null;
  const strings = ['id', 'name', 'description', 'createdAt'] as const;
  if (
    !strings.every((key) => typeof element?.[key] === 'string') ||
    typeof element?.active !== 'boolean' ||
    typeof element.player !== 'boolean' ||
    !isKind(element.kind)
  ) {
    throw new Error('Invalid element payload');
  }
  // Entries made before clocks and gauges have neither number; older ones no former names.
  const { value = 0, size = 0, formerNames = [] } = element;
  if (typeof value !== 'number' || typeof size !== 'number' || !isNameList(formerNames)) {
    throw new Error('Invalid element payload');
  }
  return { ...(element as CampaignElement), value, size, formerNames };
}

/** In the database of the campaign; the kind of the entry is that of the element. */
export const elementTrashKind: TrashKind = {
  remove: (payload) => [removeElement(fromPayload(payload).id)],
  restore: (payload) => [insertElement(fromPayload(payload))]
};

/** For reading: what is still in play first, then by name. */
export const sortElements = (
  elements: readonly CampaignElement[],
  locale: string
): CampaignElement[] =>
  [...elements].sort(
    (a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, locale)
  );

/**
 * The lists the oracle draws from: threads, and characters the player does not play. Active ones
 * first, then in the order they were added, as for the lists kept outside campaigns.
 */
export function sceneItemsOf(elements: readonly CampaignElement[]): SceneItem[] {
  const items = elements.flatMap(({ id, kind, name, active, player, createdAt }): SceneItem[] =>
    kind === 'thread' || (kind === 'character' && !player)
      ? [{ id, kind, name, active, createdAt }]
      : []
  );
  return items.sort((a, b) => Number(b.active) - Number(a.active));
}

/** A thread or character kept outside campaigns, as it joins one. */
export const elementFromSceneItem = (item: SceneItem): CampaignElement => ({
  ...item,
  formerNames: [],
  description: '',
  player: false,
  value: 0,
  size: 0
});
