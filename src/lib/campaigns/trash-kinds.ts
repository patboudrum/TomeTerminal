/** How campaigns and scenarios go to the trash. */
import type { Statement } from '$lib/storage/database';
import type { TrashKind } from '$lib/trash/trash';
import type { Scenario } from './types';

export const CAMPAIGN_KIND = 'campaign';
export const SCENARIO_KIND = 'scenario';

export const insertScenario = (scenario: Scenario): Statement => ({
  sql: 'INSERT INTO scenarios (id, name, summary, position, created_at) VALUES (?, ?, ?, ?, ?)',
  params: [scenario.id, scenario.name, scenario.summary, scenario.position, scenario.createdAt]
});

export const removeScenario = (id: string): Statement => ({
  sql: 'DELETE FROM scenarios WHERE id = ?',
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

function fromPayload(payload: unknown): Scenario {
  const item = payload as Partial<Record<keyof Scenario, unknown>> | null;
  const strings = ['id', 'name', 'summary', 'createdAt'] as const;
  if (
    !strings.every((key) => typeof item?.[key] === 'string') ||
    typeof item?.position !== 'number'
  ) {
    throw new Error('Invalid scenario payload');
  }
  return item as Scenario;
}

/** In the database of the campaign. */
export const scenarioTrashKind: TrashKind = {
  remove: (payload) => [removeScenario(fromPayload(payload).id)],
  restore: (payload) => [insertScenario(fromPayload(payload))]
};
