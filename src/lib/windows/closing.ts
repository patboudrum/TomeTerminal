/** Nothing typed is lost by closing a window (ADR-038). */
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';

/** A window that does not answer must still close. */
const PATIENCE = 5000;

const within = (done: Promise<boolean>) =>
  Promise.race([
    done.catch(() => false),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), PATIENCE))
  ]);

/**
 * Before closing, `save` runs. When it says it could not, the window stays open once, with its
 * message on screen; closing again closes it.
 */
export async function guardClose(save: () => Promise<boolean>): Promise<void> {
  let insisted = false;
  await getCurrentWebviewWindow().onCloseRequested(async (event) => {
    if (await within(save())) return;
    if (!insisted) event.preventDefault();
    insisted = true;
  });
}
