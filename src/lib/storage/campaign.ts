import { CAMPAIGN_MIGRATIONS } from './campaign-schema';
import type { Database } from './database';
import { migrate } from './migrations';
import { tauriDatabase } from './tauri';

/** Opens (creating it if needed) the database of a campaign, at the current schema. */
export async function openCampaignDatabase(campaignId: string): Promise<Database> {
  const db = tauriDatabase(campaignId);
  await migrate(db, CAMPAIGN_MIGRATIONS);
  return db;
}
