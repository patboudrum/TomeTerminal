/**
 * The latest draw from a table. Like the latest roll, it is shared state: the main window holds
 * it, so that it survives a module moving between windows.
 */
import { isDetached, tellMain } from '$lib/windows/client';
import { drawFromTable } from '../draw';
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

export function draw(table: Table): void {
  last = newDraw(drawFromTable(table));
  screen.selected = table.id;
  if (isDetached()) void tellMain('tables.draw', last);
}
