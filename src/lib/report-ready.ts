import { invoke } from '@tauri-apps/api/core';
import { runStorageSelfCheck } from '$lib/storage/self-check';

/**
 * Tells the Rust side that the page, the CSP and the IPC bridge all work. Under `--smoke-test`
 * the storage layer is checked first.
 */
export async function reportReady(): Promise<void> {
  try {
    if (await invoke<boolean>('is_smoke_test')) await runStorageSelfCheck();
    await invoke('app_ready');
  } catch (error) {
    await invoke('app_failed', { message: String(error) });
  }
}
