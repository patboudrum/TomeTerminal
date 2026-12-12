/** In the main window: which modules are in their own window. */
import { invoke } from '@tauri-apps/api/core';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import type { ModuleId } from '$lib/shell/modules';
import { CLOSED_EVENT } from './protocol';

let detached = $state.raw<readonly ModuleId[]>([]);

export function getDetached(): readonly ModuleId[] {
  return detached;
}

const remove = (id: ModuleId) => (detached = detached.filter((other) => other !== id));

export async function detachModule(id: ModuleId, title: string): Promise<void> {
  await invoke('detach_module', { module: id, title });
  detached = [...remove(id), id];
}

export async function attachModule(id: ModuleId): Promise<void> {
  await invoke('close_module', { module: id });
  remove(id);
}

/** Brings forward the window of a module, or the main window. */
export function focusWindow(id?: ModuleId): Promise<void> {
  return invoke<void>('focus_module', { module: id ?? null }).catch((error: unknown) =>
    console.error(error)
  );
}

export async function watchDetached(): Promise<void> {
  await getCurrentWebviewWindow().listen<ModuleId>(CLOSED_EVENT, (event) => remove(event.payload));
  // Windows outlive a reload of the main one.
  detached = await invoke<ModuleId[]>('detached_modules');
}
