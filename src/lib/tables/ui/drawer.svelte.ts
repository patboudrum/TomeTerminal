/**
 * The latest draw from a table. Like the latest roll, it is shared state: the main window holds
 * it, so that it survives a module moving between windows.
 */
import { createDie } from '$lib/dice';
import { isDetached, tellMain } from '$lib/windows/client';
import { drawFromTable } from '../draw';
import { getTables } from '../library/service.svelte';
import type { Table } from '../types';
import { newDraw, type LastDraw } from './last-draw';
import { screen } from './screen.svelte';

let last = $state.raw<LastDraw | null>(null);

export function getLastDraw(): LastDraw | null {
  return last;
}

/** Takes the draw made elsewhere; the same one arriving again changes nothing. */
export function showDraw(draw: LastDraw | null): void {
  if (draw?.id !== last?.id) last = draw;
}

export function draw(table: Table, times = 1): void {
  const tables = getTables() ?? [];
  const die = createDie();
  const results = Array.from({ length: times }, () =>
    drawFromTable(table, die, (id) => tables.find((stored) => stored.table.id === id)?.table)
  );
  last = newDraw(results);
  screen.selected = table.id;
  if (isDetached()) void tellMain('tables.draw', last);
}
