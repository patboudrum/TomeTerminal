import { invoke } from '@tauri-apps/api/core';
import { runAiSelfCheck } from '$lib/ai/self-check';
import { runSheetsSelfCheck } from '$lib/sheets/ui/self-check';
import { runStorageSelfCheck } from '$lib/storage/self-check';
import { runWindowSelfCheck } from '$lib/windows/self-check';

/** Reports how long a smoke test step took: the log says how close the whole is to its delay. */
async function timed(name: string, step: () => Promise<void>): Promise<void> {
  const start = performance.now();
  await step();
  await invoke('smoke_step', { name, milliseconds: Math.round(performance.now() - start) });
}

/**
 * Tells the Rust side that the page, the CSP and the IPC bridge all work. Under `--smoke-test`
 * the storage layer and a detached window are checked first.
 */
export async function reportReady(): Promise<void> {
  try {
    if (await invoke<boolean>('is_smoke_test')) {
      await timed('storage', runStorageSelfCheck);
      await timed('windows', runWindowSelfCheck);
      await timed('sheets', runSheetsSelfCheck);
      await timed('ai', runAiSelfCheck);
    }
    await invoke('app_ready');
  } catch (error) {
    await invoke('app_failed', { message: String(error) });
  }
}
