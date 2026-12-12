import type { Database } from './database';
import { LIBRARY_MIGRATIONS } from './library-schema';
import { migrate } from './migrations';
import { tauriDatabase } from './tauri';

let opened: Promise<Database> | undefined;

async function open(): Promise<Database> {
  const db = tauriDatabase(null);
  await migrate(db, LIBRARY_MIGRATIONS);
  return db;
}

/** The library database, migrated once; a failure is retried on the next call. */
export function openLibrary(): Promise<Database> {
  opened ??= open().catch((error: unknown) => {
    opened = undefined;
    throw error;
  });
  return opened;
}

/** To call when the data folder changes: the next use opens the library found there. */
export function closeLibrary(): void {
  opened = undefined;
}
