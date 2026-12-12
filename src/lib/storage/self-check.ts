import { createTrash } from '$lib/trash/trash';
import { KINDS } from '$lib/trash/kinds';
import { openCampaignDatabase } from './campaign';
import { openLibrary } from './library';
import { tauriDataFolder, tauriSettingsIO } from './tauri';

/**
 * Exercises the whole storage path in the real application. Only run by the smoke test, which
 * points the application at a temporary folder.
 */
export async function runStorageSelfCheck(): Promise<void> {
  await tauriSettingsIO.load();
  const folder = await tauriDataFolder.info();
  if (!folder.current) throw new Error('storage self-check: no data folder');
  const db = await openCampaignDatabase('smoke-test');
  const written = 'é ✓';
  await db.batch([
    { sql: 'INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', params: ['check', written] }
  ]);
  const [row] = await db.query('SELECT value FROM meta WHERE key = ?', ['check']);
  if (row?.value !== written) throw new Error('storage self-check: value not read back');

  const trash = createTrash(openLibrary, KINDS);
  const id = await trash.move({ kind: 'sample', label: written, payload: null });
  if ((await trash.restore(id)).label !== written) {
    throw new Error('storage self-check: trash entry not restored');
  }
}
