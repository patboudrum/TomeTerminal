import { HOME, type ModuleId } from './modules';

/** Open work tabs, left to right. The home tab is always first. */
export type Tabs = readonly ModuleId[];

export const INITIAL_TABS: Tabs = [HOME];

/** Appends a tab; returns the same array when it is already open. */
export function openTab(tabs: Tabs, id: ModuleId): Tabs {
  return tabs.includes(id) ? tabs : [...tabs, id];
}

/** The tab `step` places away from the active one, going round at both ends. */
export function adjacentTab(tabs: Tabs, active: ModuleId, step: 1 | -1): ModuleId {
  const index = tabs.indexOf(active);
  if (index === -1) return HOME;
  return tabs[(index + step + tabs.length) % tabs.length] ?? HOME;
}

/**
 * Closes a tab. When it was the active one, the right neighbour becomes active, else the left one.
 * The home tab and tabs that are not open are left untouched.
 */
export function closeTab(
  tabs: Tabs,
  id: ModuleId,
  active: ModuleId
): { tabs: Tabs; active: ModuleId } {
  const index = tabs.indexOf(id);
  if (id === HOME || index === -1) return { tabs, active };
  const remaining = tabs.filter((tab) => tab !== id);
  if (id !== active) return { tabs: remaining, active };
  return { tabs: remaining, active: remaining[index] ?? remaining[index - 1] ?? HOME };
}
