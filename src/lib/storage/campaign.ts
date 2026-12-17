import { prepareCampaignDatabase } from './campaign-schema';
import type { Database } from './database';
import { tauriDatabase } from './tauri';

const opening = new Map<string, Promise<Database>>();

async function open(campaignId: string): Promise<Database> {
  const db = tauriDatabase(campaignId);
  await prepareCampaignDatabase(db);
  return db;
}

/** Opens (creating it if needed) the database of a campaign, at the current schema. */
export function openCampaignDatabase(campaignId: string): Promise<Database> {
  let pending = opening.get(campaignId);
  if (!pending) {
    // Shared while it lasts only: two callers must not migrate the same file at once.
    pending = open(campaignId).finally(() => opening.delete(campaignId));
    opening.set(campaignId, pending);
  }
  return pending;
}
