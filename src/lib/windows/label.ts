/** Which window is which. A detached window shows one module and is named after it. */
import { HOME, MODULES, type ModuleId } from '$lib/shell/modules';

export const MAIN_WINDOW = 'main';
const PREFIX = 'detached-';

/** The module a window shows on its own; `undefined` for the main window. */
export function detachedModule(label: string): ModuleId | undefined {
  if (!label.startsWith(PREFIX)) return undefined;
  const name = label.slice(PREFIX.length);
  return MODULES.find((module) => module.id === name)?.id;
}

export const detachedLabel = (id: ModuleId): string => PREFIX + id;

/** The dashboard stays in the main window. */
export const canDetach = (id: ModuleId): boolean => id !== HOME;
