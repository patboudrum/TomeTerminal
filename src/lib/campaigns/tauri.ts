/** The campaign store of the desktop application. */
import { openCampaignDatabase } from '$lib/storage/campaign';
import { openLibrary } from '$lib/storage/library';
import { tauriCampaignFolders } from '$lib/storage/tauri';
import { createCampaignStore } from './store';

export const campaignStore = createCampaignStore({
  library: openLibrary,
  database: openCampaignDatabase,
  folders: tauriCampaignFolders.list
});
