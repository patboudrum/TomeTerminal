import { createDie, rollDice, type RollDie } from '$lib/dice';
import type { Draw, DrawResult, Table, WeightedTable } from './types';

function drawWeighted({ entries }: WeightedTable, rollDie: RollDie): [number, Draw] {
  const outOf = entries.reduce((total, { weight }) => total + weight, 0);
  const value = rollDie(outOf);
  let left = value;
  const index = entries.findIndex(({ weight }) => (left -= weight) <= 0);
  return [index, { kind: 'weighted', value, outOf }];
}

/** Picks one entry of a table that went through `parseTable`. */
export function drawFromTable(table: Table, rollDie: RollDie = createDie()): DrawResult {
  let index: number;
  let draw: Draw;
  if (table.mode === 'weighted') {
    [index, draw] = drawWeighted(table, rollDie);
  } else {
    const roll = rollDice(table.dice, rollDie);
    index = table.entries.findIndex(({ from, to }) => roll.total >= from && roll.total <= to);
    draw = { kind: 'dice', roll };
  }
  const entry = table.entries[index];
  if (!entry) throw new Error(`Table ${table.id} has no entry for this draw`);
  return { tableId: table.id, tableName: table.name, entry: index, text: entry.text, draw };
}
